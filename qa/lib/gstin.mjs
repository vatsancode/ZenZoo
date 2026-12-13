/** A GSTIN with a correct check digit (standard mod-36 scheme). */
export function gstin(stateCode, pan, entity = "1") {
  const body = `${stateCode}${pan}${entity}Z`;
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = chars.indexOf(body[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return body + chars[(36 - (sum % 36)) % 36];
}
