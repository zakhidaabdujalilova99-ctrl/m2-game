const EC = require('elliptic').ec;
const ec = new EC('secp256k1');

class Wallet {
  constructor() {
    this.keyPair = ec.genKeyPair();
    this.publicKey = this.keyPair.getPublic('hex');
    this.privateKey = this.keyPair.getPrivate('hex');
  }

  static fromPrivateKey(privateKeyHex) {
    const wallet = new Wallet();
    wallet.keyPair = ec.keyFromPrivate(privateKeyHex);
    wallet.publicKey = wallet.keyPair.getPublic('hex');
    wallet.privateKey = privateKeyHex;
    return wallet;
  }
}

module.exports = Wallet;
