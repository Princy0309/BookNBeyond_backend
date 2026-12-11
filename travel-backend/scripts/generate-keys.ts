import crypto from 'node:crypto';
import { generateKeyPair, exportPKCS8, exportSPKI } from 'jose';

async function generateAccessKeys(): Promise<string[]> {
  const { privateKey, publicKey } = await generateKeyPair('EdDSA', {
    crv: 'Ed25519',
    extractable: true,
  });

  const privatePem = await exportPKCS8(privateKey);
  const publicPem = await exportSPKI(publicKey);

  return [
    `JWT_ACCESS_PRIVATE_KEY=${Buffer.from(privatePem).toString('base64')}`,
    `JWT_ACCESS_PUBLIC_KEY=${Buffer.from(publicPem).toString('base64')}`,
  ];
}

async function main(): Promise<void> {
  const accessLines = await generateAccessKeys();
  const tokenPepper = crypto.randomBytes(32).toString('hex');

  console.log('\nPaste these into your .env file:\n');
  console.log(accessLines.join('\n'));
  console.log(`TOKEN_PEPPER=${tokenPepper}\n`);
}

main().catch((err) => {
  console.error('Failed to generate keys:', err);
  process.exit(1);
});