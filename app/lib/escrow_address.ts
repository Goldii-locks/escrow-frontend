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
 * for a given client and salt, matching the factory's `escrow_address` view.
 */
export function computeEscrowAddress(
  factoryContractId: string,
  clientAddress: string,
  saltHex: string,
  networkPassphrase: string
): string {
  return computeEscrowAddressForNetworkId(
    factoryContractId,
    clientAddress,
    saltHex,
    Buffer.from(hash(Buffer.from(networkPassphrase)))
  );
}

/** Same as {@link computeEscrowAddress} but takes the 32-byte network id directly. */
export function computeEscrowAddressForNetworkId(
  factoryContractId: string,
  clientAddress: string,
  saltHex: string,
  networkId: Buffer
): string {
  // The factory deploys with `sha256(client.to_xdr() || salt.to_xdr())`, which
  // binds the client into the salt (see `EscrowFactory::deploy_salt`).
  const deploySalt = hash(
    Buffer.concat([
      xdr.ScVal.scvAddress(Address.fromString(clientAddress).toScAddress()).toXDR(),
      xdr.ScVal.scvBytes(Buffer.from(hexToBytes(saltHex))).toXDR(),
    ])
  );
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId,
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: Address.fromString(factoryContractId).toScAddress(),
          salt: deploySalt,
        })
      ),
    })
  );
  return StrKey.encodeContract(hash(preimage.toXDR()));
}
