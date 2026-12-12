// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/// @title Register of diploma fingerprints
/// @notice Stores SHA-256 fingerprints and Merkle roots only: never a PDF, a name or a student number.
/// @dev ADMIN is OpenZeppelin's DEFAULT_ADMIN_ROLE. It manages roles but cannot issue or revoke.
///
/// Merkle convention, identical in scripts/merkle.js:
///   leaf = keccak256(keccak256(abi.encode(sha256Hash)))
///   node = keccak256(smaller child, larger child)
contract CertificateRegistry is AccessControl {
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");

    enum Status { Unknown, Valid, Revoked }

    /// @dev A fixed list, so that no personal data can be written in a reason.
    enum Reason { None, IssuingError, Fraud, Withdrawn, Other }

    /// @dev Fits in one storage slot. For a diploma issued in a batch, only the revocation is stored.
    struct Diploma {
        uint64 issuedAt;
        uint64 revokedAt;
        Reason reason;
    }

    struct Batch {
        bytes32 merkleRoot;
        uint64 issuedAt;
        string label; // class name, for example "GL5 2027"
    }

    /// @notice Diploma record by SHA-256 fingerprint.
    mapping(bytes32 => Diploma) public diplomas;
    /// @notice Batch record by identifier, starting at 1.
    mapping(uint256 => Batch) public batches;
    /// @notice Batch identifier by Merkle root, 0 if the root is not registered.
    mapping(bytes32 => uint256) public batchIdOf;
    uint256 public batchCount;

    event DiplomaIssued(bytes32 indexed diplomaHash, address indexed issuer);
    event BatchIssued(uint256 indexed batchId, bytes32 indexed merkleRoot, address indexed issuer, string label);
    /// @param batchId 0 for a diploma issued individually.
    event DiplomaRevoked(bytes32 indexed diplomaHash, uint256 indexed batchId, address indexed issuer, Reason reason);

    error EmptyHash();
    error AlreadyRegistered(bytes32 value);
    error UnknownDiploma(bytes32 diplomaHash);
    error AlreadyRevoked(bytes32 diplomaHash);
    error ReasonRequired();

    /// @param issuer The University account. The deployer becomes ADMIN.
    constructor(address issuer) {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ISSUER_ROLE, issuer);
    }

    /// @notice Registers one diploma. The same fingerprint cannot be issued twice.
    function issueDiploma(bytes32 diplomaHash) external onlyRole(ISSUER_ROLE) {
        if (diplomaHash == 0) revert EmptyHash();
        Diploma storage diploma = diplomas[diplomaHash];
        // The second test refuses a diploma of a batch that has already been revoked.
        if (diploma.issuedAt != 0 || diploma.revokedAt != 0) revert AlreadyRegistered(diplomaHash);
        diploma.issuedAt = uint64(block.timestamp);
        emit DiplomaIssued(diplomaHash, msg.sender);
    }

    /// @notice Registers a whole class with the root of its Merkle tree.
    function issueBatch(bytes32 merkleRoot, string calldata label)
        external
        onlyRole(ISSUER_ROLE)
        returns (uint256 batchId)
    {
        if (merkleRoot == 0) revert EmptyHash();
        if (batchIdOf[merkleRoot] != 0) revert AlreadyRegistered(merkleRoot);
        batchId = ++batchCount;
        batchIdOf[merkleRoot] = batchId;
        batches[batchId] = Batch(merkleRoot, uint64(block.timestamp), label);
        emit BatchIssued(batchId, merkleRoot, msg.sender, label);
    }

    /// @notice Status of a diploma issued individually.
    function verifyDiploma(bytes32 diplomaHash) public view returns (Status) {
        Diploma storage diploma = diplomas[diplomaHash];
        if (diploma.issuedAt == 0) return Status.Unknown;
        return diploma.revokedAt == 0 ? Status.Valid : Status.Revoked;
    }

    /// @notice Status of a diploma issued in a batch. A wrong proof gives Unknown.
    /// @dev The root is read from storage, never supplied by the caller.
    function verifyBatchDiploma(uint256 batchId, bytes32 diplomaHash, bytes32[] calldata proof)
        public
        view
        returns (Status)
    {
        bytes32 root = batches[batchId].merkleRoot;
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(diplomaHash))));
        if (root == 0 || !MerkleProof.verifyCalldata(proof, root, leaf)) return Status.Unknown;
        return diplomas[diplomaHash].revokedAt == 0 ? Status.Valid : Status.Revoked;
    }

    /// @notice Revokes a diploma issued individually.
    function revokeDiploma(bytes32 diplomaHash, Reason reason) external onlyRole(ISSUER_ROLE) {
        _revoke(verifyDiploma(diplomaHash), diplomaHash, 0, reason);
    }

    /// @notice Revokes one diploma of a batch. The rest of the batch stays valid.
    function revokeBatchDiploma(uint256 batchId, bytes32 diplomaHash, bytes32[] calldata proof, Reason reason)
        external
        onlyRole(ISSUER_ROLE)
    {
        _revoke(verifyBatchDiploma(batchId, diplomaHash, proof), diplomaHash, batchId, reason);
    }

    function _revoke(Status status, bytes32 diplomaHash, uint256 batchId, Reason reason) private {
        if (status == Status.Unknown) revert UnknownDiploma(diplomaHash);
        if (status == Status.Revoked) revert AlreadyRevoked(diplomaHash);
        if (reason == Reason.None) revert ReasonRequired();
        diplomas[diplomaHash].revokedAt = uint64(block.timestamp);
        diplomas[diplomaHash].reason = reason;
        emit DiplomaRevoked(diplomaHash, batchId, msg.sender, reason);
    }
}
