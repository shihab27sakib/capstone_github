// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title DocumentVerification
 * @notice Academic certificate fingerprint registry & revocation contract.
 *         Stores only cryptographic SHA-256 document hashes, issuer wallet addresses,
 *         timestamps, and revocation status. Personal student PII is never stored on-chain.
 */
contract DocumentVerification {
    address public admin;

    struct Issuer {
        bool isAuthorized;
        string institutionCode;
        string institutionName;
        uint256 registeredAt;
    }

    struct DocumentRecord {
        string certificateId;
        string documentHash;
        address issuer;
        uint256 issuedAt;
        bool exists;
        bool revoked;
        uint256 revokedAt;
        string revocationReason;
    }

    mapping(address => Issuer) public issuers;
    mapping(string => DocumentRecord) private documents;
    string[] private certificateIds;

    event AdminTransferred(address indexed previousAdmin, address indexed newAdmin);
    event IssuerRegistered(
        address indexed issuer,
        string institutionCode,
        string institutionName,
        uint256 timestamp
    );
    event IssuerRemoved(address indexed issuer, uint256 timestamp);
    event DocumentIssued(
        string indexed certificateIdHash,
        string certificateId,
        string documentHash,
        address indexed issuer,
        uint256 issuedAt
    );
    event DocumentRevoked(
        string indexed certificateIdHash,
        string certificateId,
        address indexed revokedBy,
        uint256 revokedAt,
        string reason
    );

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin can perform this action");
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    function transferAdmin(address newAdmin) external onlyAdmin {
        require(newAdmin != address(0), "Invalid admin address");
        address prev = admin;
        admin = newAdmin;
        emit AdminTransferred(prev, newAdmin);
    }

    function registerIssuer(
        address issuer,
        string calldata institutionCode,
        string calldata institutionName
    ) external onlyAdmin {
        require(issuer != address(0), "Invalid issuer address");
        require(bytes(institutionCode).length > 0, "Institution code required");
        require(bytes(institutionName).length > 0, "Institution name required");

        issuers[issuer] = Issuer({
            isAuthorized: true,
            institutionCode: institutionCode,
            institutionName: institutionName,
            registeredAt: block.timestamp
        });

        emit IssuerRegistered(issuer, institutionCode, institutionName, block.timestamp);
    }

    function removeIssuer(address issuer) external onlyAdmin {
        require(issuers[issuer].isAuthorized, "Issuer is not currently authorized");
        issuers[issuer].isAuthorized = false;
        emit IssuerRemoved(issuer, block.timestamp);
    }

    function isAuthorizedIssuer(address issuer) external view returns (bool) {
        return issuers[issuer].isAuthorized;
    }

    function getIssuer(address issuer)
        external
        view
        returns (
            bool isAuthorized,
            string memory institutionCode,
            string memory institutionName,
            uint256 registeredAt
        )
    {
        Issuer storage info = issuers[issuer];
        return (
            info.isAuthorized,
            info.institutionCode,
            info.institutionName,
            info.registeredAt
        );
    }

    /**
     * @notice Issue a certificate fingerprint on-chain.
     * @dev Prevents duplicate issuance. Can be called directly by an authorized
     *      institution wallet or submitted by the platform admin on behalf of an
     *      authorized institution wallet.
     */
    function issueDocument(
        string calldata certificateId,
        string calldata documentHash,
        address issuerAddress
    ) external {
        require(bytes(certificateId).length > 0, "Certificate ID required");
        require(bytes(documentHash).length == 64, "Valid 64-char SHA-256 hex hash required");
        require(issuerAddress != address(0), "Issuer address required");
        require(!documents[certificateId].exists, "Duplicate certificate ID");

        if (msg.sender == admin) {
            require(issuers[issuerAddress].isAuthorized, "Target institution is not authorized");
        } else {
            require(msg.sender == issuerAddress, "Caller must match issuer address");
            require(issuers[msg.sender].isAuthorized, "Caller is not an authorized institution");
        }

        documents[certificateId] = DocumentRecord({
            certificateId: certificateId,
            documentHash: documentHash,
            issuer: issuerAddress,
            issuedAt: block.timestamp,
            exists: true,
            revoked: false,
            revokedAt: 0,
            revocationReason: ""
        });

        certificateIds.push(certificateId);

        emit DocumentIssued(
            certificateId,
            certificateId,
            documentHash,
            issuerAddress,
            block.timestamp
        );
    }

    /**
     * @notice Read-only verification without requiring wallet connection.
     */
    function verifyDocument(string calldata certificateId, string calldata documentHash)
        external
        view
        returns (
            bool isValid,
            bool exists,
            bool isRevoked,
            address issuer,
            uint256 issuedAt,
            uint256 revokedAt,
            string memory storedHash
        )
    {
        DocumentRecord storage doc = documents[certificateId];
        if (!doc.exists) {
            return (false, false, false, address(0), 0, 0, "");
        }

        bool hashMatches = keccak256(bytes(doc.documentHash)) == keccak256(bytes(documentHash));
        bool valid = hashMatches && !doc.revoked;

        return (
            valid,
            true,
            doc.revoked,
            doc.issuer,
            doc.issuedAt,
            doc.revokedAt,
            doc.documentHash
        );
    }

    function getDocument(string calldata certificateId)
        external
        view
        returns (
            string memory id,
            string memory documentHash,
            address issuer,
            uint256 issuedAt,
            bool exists,
            bool revoked,
            uint256 revokedAt,
            string memory revocationReason
        )
    {
        DocumentRecord storage doc = documents[certificateId];
        return (
            doc.certificateId,
            doc.documentHash,
            doc.issuer,
            doc.issuedAt,
            doc.exists,
            doc.revoked,
            doc.revokedAt,
            doc.revocationReason
        );
    }

    function revokeDocument(string calldata certificateId, string calldata reason) external {
        DocumentRecord storage doc = documents[certificateId];
        require(doc.exists, "Certificate does not exist");
        require(!doc.revoked, "Certificate already revoked");
        require(
            msg.sender == admin || msg.sender == doc.issuer,
            "Only admin or issuing institution can revoke"
        );

        doc.revoked = true;
        doc.revokedAt = block.timestamp;
        doc.revocationReason = reason;

        emit DocumentRevoked(
            certificateId,
            certificateId,
            msg.sender,
            block.timestamp,
            reason
        );
    }

    function getCertificateCount() external view returns (uint256) {
        return certificateIds.length;
    }

    function getCertificateIdAt(uint256 index) external view returns (string memory) {
        require(index < certificateIds.length, "Index out of bounds");
        return certificateIds[index];
    }
}
