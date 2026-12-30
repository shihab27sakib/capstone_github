const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DocumentVerification Smart Contract", function () {
  let contract;
  let admin, institution, secondInstitution, unauthorized, student;
  const sampleHash = "a".repeat(64);
  const modifiedHash = "b".repeat(64);

  beforeEach(async function () {
    [admin, institution, secondInstitution, unauthorized, student] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("DocumentVerification");
    contract = await Factory.deploy();
    await contract.waitForDeployment();
  });

  it("Sets deployer as admin and supports admin transfer", async function () {
    expect(await contract.admin()).to.equal(admin.address);
    await expect(contract.transferAdmin(secondInstitution.address))
      .to.emit(contract, "AdminTransferred")
      .withArgs(admin.address, secondInstitution.address);
    expect(await contract.admin()).to.equal(secondInstitution.address);
  });

  it("Allows admin to register, inspect, and remove an authorized issuer", async function () {
    await expect(
      contract.registerIssuer(institution.address, "MIT-01", "Massachusetts Institute of Tech")
    ).to.emit(contract, "IssuerRegistered");

    expect(await contract.isAuthorizedIssuer(institution.address)).to.equal(true);
    const info = await contract.getIssuer(institution.address);
    expect(info.isAuthorized).to.equal(true);
    expect(info.institutionCode).to.equal("MIT-01");
    expect(info.institutionName).to.equal("Massachusetts Institute of Tech");

    await expect(contract.removeIssuer(institution.address))
      .to.emit(contract, "IssuerRemoved");
    expect(await contract.isAuthorizedIssuer(institution.address)).to.equal(false);
  });

  it("Blocks unauthorized accounts from registering issuers or issuing documents", async function () {
    await expect(
      contract
        .connect(unauthorized)
        .registerIssuer(unauthorized.address, "FAKE-01", "Fake University")
    ).to.be.revertedWith("Only admin can perform this action");

    await expect(
      contract
        .connect(unauthorized)
        .issueDocument("CERT-2026-001", sampleHash, unauthorized.address)
    ).to.be.revertedWith("Caller is not an authorized institution");
  });

  it("Validates 64-char SHA-256 hash format and prevents duplicate certificate IDs", async function () {
    await contract.registerIssuer(institution.address, "OXF-01", "Oxbridge University");

    await expect(
      contract.connect(institution).issueDocument("CERT-2026-001", "short-hash", institution.address)
    ).to.be.revertedWith("Valid 64-char SHA-256 hex hash required");

    await contract
      .connect(institution)
      .issueDocument("CERT-2026-001", sampleHash, institution.address);

    await expect(
      contract.connect(institution).issueDocument("CERT-2026-001", modifiedHash, institution.address)
    ).to.be.revertedWith("Duplicate certificate ID");
  });

  it("Allows authorized institution to issue and publicly verify a certificate without wallet auth", async function () {
    await contract.registerIssuer(institution.address, "OXF-01", "Oxbridge University");

    await expect(
      contract.connect(institution).issueDocument("CERT-2026-001", sampleHash, institution.address)
    ).to.emit(contract, "DocumentIssued");

    expect(await contract.getCertificateCount()).to.equal(1);
    expect(await contract.getCertificateIdAt(0)).to.equal("CERT-2026-001");

    const [isValid, exists, isRevoked, issuer, issuedAt, revokedAt, storedHash] = await contract
      .connect(student)
      .verifyDocument("CERT-2026-001", sampleHash);

    expect(isValid).to.equal(true);
    expect(exists).to.equal(true);
    expect(isRevoked).to.equal(false);
    expect(issuer).to.equal(institution.address);
    expect(issuedAt).to.be.gt(0);
    expect(revokedAt).to.equal(0);
    expect(storedHash).to.equal(sampleHash);

    const doc = await contract.connect(student).getDocument("CERT-2026-001");
    expect(doc.exists).to.equal(true);
    expect(doc.documentHash).to.equal(sampleHash);
  });

  it("Detects hash tampering during verification", async function () {
    await contract.registerIssuer(institution.address, "OXF-01", "Oxbridge University");
    await contract.connect(institution).issueDocument("CERT-2026-001", sampleHash, institution.address);

    const [isValid, exists, isRevoked] = await contract.verifyDocument("CERT-2026-001", modifiedHash);
    expect(isValid).to.equal(false);
    expect(exists).to.equal(true);
    expect(isRevoked).to.equal(false);
  });

  it("Enforces issuer/admin-only revocation, blocks double revocation, and reflects revocation on-chain", async function () {
    await contract.registerIssuer(institution.address, "OXF-01", "Oxbridge University");
    await contract.connect(institution).issueDocument("CERT-2026-001", sampleHash, institution.address);

    await expect(
      contract.connect(unauthorized).revokeDocument("CERT-2026-001", "Unauthorized attempt")
    ).to.be.revertedWith("Only admin or issuing institution can revoke");

    await expect(
      contract.connect(institution).revokeDocument("CERT-2026-001", "Academic misconduct")
    ).to.emit(contract, "DocumentRevoked");

    await expect(
      contract.connect(admin).revokeDocument("CERT-2026-001", "Duplicate revoke")
    ).to.be.revertedWith("Certificate already revoked");

    const [isValid, exists, isRevoked, , , revokedAt] = await contract.verifyDocument(
      "CERT-2026-001",
      sampleHash
    );
    expect(isValid).to.equal(false);
    expect(exists).to.equal(true);
    expect(isRevoked).to.equal(true);
    expect(revokedAt).to.be.gt(0);
  });
});
