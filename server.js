const express = require('express');
const path = require('path');
const { Blockchain, Transaction } = require('./src/blockchain');
const Wallet = require('./src/wallet');

const app = express();
const port = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const myCoin = new Blockchain();
const usdtBalances = {}; // Local mapping for simulated USDT balances

app.get('/api/chain', (req, res) => {
    res.json(myCoin.chain);
});

app.get('/api/difficulty', (req, res) => {
    res.json({ difficulty: myCoin.difficulty });
});

app.post('/api/balance', (req, res) => {
    const { address } = req.body;
    if (!address) return res.status(400).json({ error: "Address required" });
    
    res.json({
        m2coin: myCoin.getBalanceOfAddress(address),
        usdt: usdtBalances[address] || 0
    });
});

app.post('/api/mining-job', (req, res) => {
    const { address } = req.body;
    if (!address) return res.status(400).json({ error: "Mining address required" });

    const job = myCoin.getMiningJob(address);
    res.json(job);
});

app.post('/api/submit-block', (req, res) => {
    try {
        const { block } = req.body;
        myCoin.submitMinedBlock(block);
        res.json({ message: "Block successfully verified and added!", success: true });
    } catch (error) {
        res.status(400).json({ error: error.message, success: false });
    }
});

app.post('/api/swap', (req, res) => {
    // Simulated swap from M2Coin to USDT
    const { address, amount } = req.body;
    const parsedAmount = parseFloat(amount);
    
    if (!address || isNaN(parsedAmount) || parsedAmount <= 0) {
        return res.status(400).json({ error: "Invalid swap request" });
    }

    const currentBalance = myCoin.getBalanceOfAddress(address);
    if (currentBalance < parsedAmount) {
        return res.status(400).json({ error: "Insufficient M2Coin balance" });
    }

    // Exchange rate: 10 M2Coin = 1 USDT
    const usdtEarned = parsedAmount / 10;

    // Create a transaction that deducts M2Coin by using null fromAddress and negative amount
    const burnTx = new Transaction(null, address, -parsedAmount);
    myCoin.pendingTransactions.push(burnTx);

    if (!usdtBalances[address]) usdtBalances[address] = 0;
    usdtBalances[address] += usdtEarned;

    res.json({ message: `Swapped ${parsedAmount} M2Coin for ${usdtEarned} USDT`, usdt: usdtBalances[address] });
});

app.listen(port, () => {
    console.log(`🚀 Advanced Server running on http://localhost:${port}`);
});
