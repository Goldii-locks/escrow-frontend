import { Address, hash, StrKey, xdr } from "@stellar/stellar-sdk";

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Deterministically computes the escrow contract address a factory will deploy
 * for a given salt, matching the factory's `escrow_address` view.
 */
export function computeEscrowAddress(
  factoryContractId: string,
  saltHex: string,
  networkPassphrase: string
): string {
  const networkId = hash(Buffer.from(networkPassphrase));
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId,
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: Address.fromString(factoryContractId).toScAddress(),
          salt: Buffer.from(hexToBytes(saltHex)),
        })
      ),
    })
  );
  return StrKey.encodeContract(hash(preimage.toXDR()));
}
