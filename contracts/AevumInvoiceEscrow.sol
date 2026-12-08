// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20Minimal {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}

/**
 * @title AevumInvoiceEscrow
 * @notice Institutional B2B tUSD8 stablecoin invoice escrow with Confirmation-of-Payee
 *         (payeeVerificationHash) recipient binding and expiry-guarded payer refunds.
 */
contract AevumInvoiceEscrow {
    enum InvoiceStatus {
        None,
        Created,
        Funded,
        Released,
        Refunded
    }

    struct Invoice {
        address payer;
        address payee;
        uint256 amount;
        uint256 feeAmount;
        uint64 expiresAt;
        bytes32 payeeVerificationHash;
        bytes32 invoiceRefHash;
        InvoiceStatus status;
    }

    address public immutable tUsd8;
    address public immutable feeCollector;
    uint16 public constant FEE_BPS = 15; // 0.15% institutional escrow fee
    uint16 public constant BPS_DENOMINATOR = 10_000;

    uint256 private _locked = 1;
    mapping(bytes32 => Invoice) public invoices;

    event InvoiceCreated(
        bytes32 indexed invoiceId,
        address indexed payer,
        address indexed payee,
        uint256 amount,
        uint64 expiresAt,
        bytes32 payeeVerificationHash
    );
    event EscrowFunded(bytes32 indexed invoiceId, address indexed payer, uint256 amount);
    event EscrowReleased(bytes32 indexed invoiceId, address indexed payee, uint256 netAmount, uint256 feeAmount);
    event EscrowRefunded(bytes32 indexed invoiceId, address indexed payer, uint256 amount);

    error ZeroAddress();
    error InvalidAmount();
    error InvalidExpiry();
    error InvoiceAlreadyExists();
    error InvalidStatus();
    error UnauthorizedCaller();
    error PayeeVerificationMismatch();
    error EscrowNotExpired();
    error TokenTransferFailed();
    error ReentrancyBlocked();

    modifier nonReentrant() {
        if (_locked != 1) revert ReentrancyBlocked();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(address _tUsd8, address _feeCollector) {
        if (_tUsd8 == address(0) || _feeCollector == address(0)) revert ZeroAddress();
        tUsd8 = _tUsd8;
        feeCollector = _feeCollector;
    }

    /**
     * @notice Create a Confirmation-of-Payee bound tUSD8 invoice record.
     * @param invoiceId Deterministic invoice identifier (keccak256 of ref + payer + payee + amount).
     * @param payee Recipient payout address.
     * @param amount Total tUSD8 atomic units (6 decimals).
     * @param expiresAt Unix timestamp after which payer can reclaim funded escrow.
     * @param payeeVerificationHash keccak256(abi.encodePacked(normalizedPayeeName, payee)).
     * @param invoiceRefHash keccak256(bytes(invoiceReference)).
     */
    function createInvoice(
        bytes32 invoiceId,
        address payee,
        uint256 amount,
        uint64 expiresAt,
        bytes32 payeeVerificationHash,
        bytes32 invoiceRefHash
    ) external {
        if (payee == address(0)) revert ZeroAddress();
        if (amount == 0) revert InvalidAmount();
        if (expiresAt <= block.timestamp) revert InvalidExpiry();
        if (payeeVerificationHash == bytes32(0)) revert PayeeVerificationMismatch();
        if (invoices[invoiceId].status != InvoiceStatus.None) revert InvoiceAlreadyExists();

        uint256 feeAmount = (amount * FEE_BPS) / BPS_DENOMINATOR;

        invoices[invoiceId] = Invoice({
            payer: msg.sender,
            payee: payee,
            amount: amount,
            feeAmount: feeAmount,
            expiresAt: expiresAt,
            payeeVerificationHash: payeeVerificationHash,
            invoiceRefHash: invoiceRefHash,
            status: InvoiceStatus.Created
        });

        emit InvoiceCreated(invoiceId, msg.sender, payee, amount, expiresAt, payeeVerificationHash);
    }

    /**
     * @notice Deposit tUSD8 into escrow after asserting Confirmation-of-Payee hash match.
     */
    function fundInvoice(bytes32 invoiceId, bytes32 expectedPayeeVerificationHash) external nonReentrant {
        Invoice storage inv = invoices[invoiceId];
        if (inv.status != InvoiceStatus.Created) revert InvalidStatus();
        if (msg.sender != inv.payer) revert UnauthorizedCaller();
        if (block.timestamp >= inv.expiresAt) revert InvalidExpiry();
        if (inv.payeeVerificationHash != expectedPayeeVerificationHash) revert PayeeVerificationMismatch();

        inv.status = InvoiceStatus.Funded;
        bool ok = IERC20Minimal(tUsd8).transferFrom(msg.sender, address(this), inv.amount);
        if (!ok) revert TokenTransferFailed();

        emit EscrowFunded(invoiceId, msg.sender, inv.amount);
    }

    /**
     * @notice Release escrowed tUSD8 to verified payee upon delivery attestation by payer.
     */
    function releaseEscrow(bytes32 invoiceId) external nonReentrant {
        Invoice storage inv = invoices[invoiceId];
        if (inv.status != InvoiceStatus.Funded) revert InvalidStatus();
        if (msg.sender != inv.payer) revert UnauthorizedCaller();

        inv.status = InvoiceStatus.Released;
        uint256 netAmount = inv.amount - inv.feeAmount;

        if (!IERC20Minimal(tUsd8).transfer(inv.payee, netAmount)) revert TokenTransferFailed();
        if (inv.feeAmount > 0) {
            if (!IERC20Minimal(tUsd8).transfer(feeCollector, inv.feeAmount)) revert TokenTransferFailed();
        }

        emit EscrowReleased(invoiceId, inv.payee, netAmount, inv.feeAmount);
    }

    /**
     * @notice Refund escrowed tUSD8 back to payer once expiry timestamp has elapsed.
     */
    function refundExpired(bytes32 invoiceId) external nonReentrant {
        Invoice storage inv = invoices[invoiceId];
        if (inv.status != InvoiceStatus.Funded) revert InvalidStatus();
        if (msg.sender != inv.payer) revert UnauthorizedCaller();
        if (block.timestamp < inv.expiresAt) revert EscrowNotExpired();

        inv.status = InvoiceStatus.Refunded;
        if (!IERC20Minimal(tUsd8).transfer(inv.payer, inv.amount)) revert TokenTransferFailed();

        emit EscrowRefunded(invoiceId, inv.payer, inv.amount);
    }
}
