const { Block, Transaction } = require('./src/blockchain');
const SHA256 = require('crypto-js/sha256');

const tx1 = new Transaction(null, 'userA', 100);
const transactions = [tx1];
const serverBlock = new Block(12345, transactions, 'prevHash');

const jobObj = JSON.parse(JSON.stringify(serverBlock));
const clientTxString = JSON.stringify(jobObj.transactions);
const serverTxString = JSON.stringify(serverBlock.transactions);

console.log('Match?', clientTxString === serverTxString);

const submittedBlock = new Block(jobObj.timestamp, jobObj.transactions, jobObj.previousHash);
console.log('Match After Submit?', JSON.stringify(submittedBlock.transactions) === serverTxString);

jobObj.nonce = 5;
const clientHash = SHA256(jobObj.previousHash + jobObj.timestamp + JSON.stringify(jobObj.transactions) + jobObj.nonce).toString();

submittedBlock.nonce = 5;
const serverHash = submittedBlock.calculateHash();

console.log('Hashes match?', clientHash === serverHash);
