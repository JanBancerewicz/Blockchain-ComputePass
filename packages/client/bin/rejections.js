import { getAddress } from "ethers";
import { encodeUuid, registryInterface } from "../src/index.js";

export function negativeCall(operation, uuid, version, recipient) {
  const id = encodeUuid(uuid);
  if (operation === "transfer")
    return registryInterface.encodeFunctionData(operation, [
      id,
      getAddress(recipient),
      version,
    ]);
  if (operation === "redeem")
    return registryInterface.encodeFunctionData(operation, [id, version]);
  throw new Error("Choose transfer or redeem.");
}
