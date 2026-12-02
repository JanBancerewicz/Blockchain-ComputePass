// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Transferable, single-use GPU allocations. UUIDs are the 16 raw bytes
/// of the usual hexadecimal UUID in display order, with hyphens removed.
contract ComputePass {
    enum Status { Active, Redeemed }

    struct Metadata {
        string name;
        string gpuModel;
        uint16 gpuCount;
        uint32 durationMinutes;
        string cluster;
        string description;
    }

    struct Asset {
        bytes16 id;
        address owner;
        Status status;
        uint64 version;
        uint64 createdAt;
        Metadata metadata;
    }

    error IssuerOnly();
    error OwnerOnly();
    error InvalidId();
    error InvalidRecipient();
    error InvalidMetadata();
    error AlreadyExists();
    error UnknownAsset();
    error AlreadyRedeemed();
    error VersionMismatch();
    error InvalidIndex();

    event Issued(bytes16 indexed id, address indexed issuer, address indexed owner, uint64 version);
    event Transferred(bytes16 indexed id, address indexed from, address indexed to, uint64 version);
    event Redeemed(bytes16 indexed id, address indexed owner, uint64 version);

    address public immutable issuer = msg.sender;
    mapping(bytes16 => Asset) private assets;
    bytes16[] private ids;

    function assetCount() external view returns (uint256) {
        return ids.length;
    }

    function assetIdAt(uint256 index) external view returns (bytes16) {
        if (index >= ids.length) revert InvalidIndex();
        return ids[index];
    }

    function exists(bytes16 id) public view returns (bool) {
        return assets[id].version != 0;
    }

    function getAsset(bytes16 id) external view returns (Asset memory) {
        if (!exists(id)) revert UnknownAsset();
        return assets[id];
    }

    function issue(bytes16 id, address recipient, Metadata calldata metadata) external {
        if (msg.sender != issuer) revert IssuerOnly();
        if (id == bytes16(0)) revert InvalidId();
        if (exists(id)) revert AlreadyExists();
        if (recipient == address(0)) revert InvalidRecipient();
        if (
            !_validLabel(metadata.name, 96) || !_validLabel(metadata.gpuModel, 64) ||
            !_validLabel(metadata.cluster, 96) || bytes(metadata.description).length > 512 ||
            metadata.gpuCount == 0 || metadata.durationMinutes == 0
        ) revert InvalidMetadata();

        assets[id] = Asset(id, recipient, Status.Active, 1, uint64(block.timestamp), metadata);
        ids.push(id);
        emit Issued(id, msg.sender, recipient, 1);
    }

    function transfer(bytes16 id, address recipient, uint64 expectedVersion) external {
        Asset storage asset = _activeOwnedAsset(id, expectedVersion);
        if (recipient == address(0) || recipient == msg.sender) revert InvalidRecipient();
        asset.owner = recipient;
        asset.version++;
        emit Transferred(id, msg.sender, recipient, asset.version);
    }

    function redeem(bytes16 id, uint64 expectedVersion) external {
        Asset storage asset = _activeOwnedAsset(id, expectedVersion);
        asset.status = Status.Redeemed;
        asset.version++;
        emit Redeemed(id, msg.sender, asset.version);
    }

    function _activeOwnedAsset(bytes16 id, uint64 expectedVersion) private view returns (Asset storage asset) {
        asset = assets[id];
        if (asset.version == 0) revert UnknownAsset();
        if (asset.owner != msg.sender) revert OwnerOnly();
        if (asset.status == Status.Redeemed) revert AlreadyRedeemed();
        if (asset.version != expectedVersion) revert VersionMismatch();
    }

    function _validLabel(string calldata label, uint256 maxBytes) private pure returns (bool) {
        bytes calldata value = bytes(label);
        if (value.length > maxBytes) return false;
        for (uint256 i = 0; i < value.length; i++) {
            if (value[i] > 0x20) return true;
        }
        return false;
    }
}
