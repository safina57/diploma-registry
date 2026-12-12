const { expect } = require("chai");
const { ethers } = require("hardhat");
const { fingerprint, buildBatch } = require("../scripts/merkle");

const Status = { Unknown: 0n, Valid: 1n, Revoked: 2n };
const Reason = { None: 0, IssuingError: 1, Fraud: 2 };

describe("CertificateRegistry", () => {
  const diploma = fingerprint("Fictional diploma");
  const modified = fingerprint("Fictional diploma, modified");
  const classHashes = Array.from({ length: 10 }, (_, i) => fingerprint(`Fictional diploma ${i}`));
  const { root, proofs } = buildBatch(classHashes);
  let registry, admin, issuer, stranger;

  beforeEach(async () => {
    [admin, issuer, stranger] = await ethers.getSigners();
    const factory = await ethers.getContractFactory("CertificateRegistry", admin);
    registry = (await factory.deploy(issuer.address)).connect(issuer);
  });

  const refusedFor = (call, account) =>
    expect(call)
      .to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount")
      .withArgs(account.address, ethers.id("ISSUER_ROLE"));

  describe("The 8 required cases", () => {
    it("1. issues a diploma", async () => {
      await expect(registry.issueDiploma(diploma))
        .to.emit(registry, "DiplomaIssued")
        .withArgs(diploma, issuer.address);
      expect((await registry.diplomas(diploma)).issuedAt).to.be.greaterThan(0n);
    });

    it("2. rejects a second issue of the same diploma", async () => {
      await registry.issueDiploma(diploma);
      await expect(registry.issueDiploma(diploma))
        .to.be.revertedWithCustomError(registry, "AlreadyRegistered")
        .withArgs(diploma);
    });

    it("3. rejects an issue by an unauthorised account", async () => {
      await refusedFor(registry.connect(stranger).issueDiploma(diploma), stranger);
      await refusedFor(registry.connect(stranger).issueBatch(root, "Class"), stranger);
      expect(await registry.verifyDiploma(diploma)).to.equal(Status.Unknown);
    });

    it("4. verifies a diploma, and does not recognise a modified one", async () => {
      await registry.issueDiploma(diploma);
      expect(await registry.connect(stranger).verifyDiploma(diploma)).to.equal(Status.Valid);
      expect(await registry.verifyDiploma(modified)).to.equal(Status.Unknown);
    });

    it("5. revokes a diploma with a reason", async () => {
      await registry.issueDiploma(diploma);
      await expect(registry.revokeDiploma(diploma, Reason.Fraud))
        .to.emit(registry, "DiplomaRevoked")
        .withArgs(diploma, 0, issuer.address, Reason.Fraud);
    });

    it("6. shows a revoked diploma as revoked", async () => {
      await registry.issueDiploma(diploma);
      await registry.revokeDiploma(diploma, Reason.Fraud);
      expect(await registry.verifyDiploma(diploma)).to.equal(Status.Revoked);
      expect((await registry.diplomas(diploma)).reason).to.equal(Reason.Fraud);
    });

    it("7. accepts the valid Merkle proof of every diploma of a class", async () => {
      await expect(registry.issueBatch(root, "Class"))
        .to.emit(registry, "BatchIssued")
        .withArgs(1, root, issuer.address, "Class");
      for (const [i, hash] of classHashes.entries()) {
        expect(await registry.verifyBatchDiploma(1, hash, proofs[i])).to.equal(Status.Valid);
      }
    });

    it("8. rejects an incorrect Merkle proof", async () => {
      await registry.issueBatch(root, "Class");
      const altered = [modified, ...proofs[0].slice(1)];
      expect(await registry.verifyBatchDiploma(1, classHashes[0], altered)).to.equal(Status.Unknown);
      expect(await registry.verifyBatchDiploma(1, classHashes[0], proofs[1])).to.equal(Status.Unknown);
      expect(await registry.verifyBatchDiploma(1, classHashes[0], [])).to.equal(Status.Unknown);
      expect(await registry.verifyBatchDiploma(1, modified, proofs[0])).to.equal(Status.Unknown);
      expect(await registry.verifyBatchDiploma(2, classHashes[0], proofs[0])).to.equal(Status.Unknown);
    });
  });

  describe("Other rules of the subject", () => {
    it("revokes one diploma of a batch and keeps the others valid", async () => {
      await registry.issueBatch(root, "Class");
      await expect(registry.revokeBatchDiploma(1, classHashes[3], proofs[3], Reason.IssuingError))
        .to.emit(registry, "DiplomaRevoked")
        .withArgs(classHashes[3], 1, issuer.address, Reason.IssuingError);
      for (const [i, hash] of classHashes.entries()) {
        const expected = i === 3 ? Status.Revoked : Status.Valid;
        expect(await registry.verifyBatchDiploma(1, hash, proofs[i])).to.equal(expected);
      }
    });

    it("rejects a revocation by an unauthorised account", async () => {
      await registry.issueDiploma(diploma);
      await registry.issueBatch(root, "Class");
      const intruder = registry.connect(stranger);
      await refusedFor(intruder.revokeDiploma(diploma, Reason.Fraud), stranger);
      await refusedFor(intruder.revokeBatchDiploma(1, classHashes[0], proofs[0], Reason.Fraud), stranger);
    });

    it("rejects a revocation that is unknown, repeated or without a reason", async () => {
      const rejects = (call, error) => expect(call).to.be.revertedWithCustomError(registry, error);
      await rejects(registry.revokeDiploma(diploma, Reason.Fraud), "UnknownDiploma");
      await registry.issueDiploma(diploma);
      await rejects(registry.revokeDiploma(diploma, Reason.None), "ReasonRequired");
      await registry.revokeDiploma(diploma, Reason.Fraud);
      await rejects(registry.revokeDiploma(diploma, Reason.Fraud), "AlreadyRevoked");
      await rejects(registry.issueDiploma(diploma), "AlreadyRegistered");
      await registry.issueBatch(root, "Class");
      await rejects(registry.revokeBatchDiploma(1, classHashes[0], proofs[1], Reason.Fraud), "UnknownDiploma");
    });

    it("rejects an empty hash and a batch registered twice", async () => {
      const rejects = (call, error) => expect(call).to.be.revertedWithCustomError(registry, error);
      await rejects(registry.issueDiploma(ethers.ZeroHash), "EmptyHash");
      await rejects(registry.issueBatch(ethers.ZeroHash, "Class"), "EmptyHash");
      await registry.issueBatch(root, "Class");
      await rejects(registry.issueBatch(root, "Class again"), "AlreadyRegistered");
    });

    it("lets only the ADMIN manage issuers, and the ADMIN cannot issue", async () => {
      const role = await registry.ISSUER_ROLE();
      await refusedFor(registry.connect(admin).issueDiploma(diploma), admin);
      await expect(registry.grantRole(role, stranger.address))
        .to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
      await registry.connect(admin).revokeRole(role, issuer.address);
      await refusedFor(registry.issueDiploma(diploma), issuer);
      await registry.connect(admin).grantRole(role, stranger.address);
      await registry.connect(stranger).issueDiploma(diploma);
      expect(await registry.verifyDiploma(diploma)).to.equal(Status.Valid);
    });
  });
});
