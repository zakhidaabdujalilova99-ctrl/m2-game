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

// Mining Pool State
const POOL_ADDRESS = "0xPOOL_REWARD_ADDRESS_M2COIN_MINING_POOL";
let poolShares = {};
const poolDifficulty = 3; // Easier than network difficulty (4)

app.get('/api/chain', (req, res) => {
    res.json(myCoin.chain);
});

app.get('/api/difficulty', (req, res) => {
    res.json({ difficulty: myCoin.difficulty });
});

app.get('/api/mempool', (req, res) => {
    res.json(myCoin.pendingTransactions);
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

// POOL ENDPOINTS
app.get('/api/pool/info', (req, res) => {
    res.json({
        networkDifficulty: myCoin.difficulty,
        poolDifficulty: poolDifficulty,
        connectedMiners: Object.keys(poolShares).length,
        poolShares: poolShares
    });
});

app.post('/api/pool/job', (req, res) => {
    // The block reward goes to the pool
    const job = myCoin.getMiningJob(POOL_ADDRESS);
    res.json({ job, poolDifficulty });
});

app.post('/api/pool/submit-share', (req, res) => {
    try {
        const { block, address } = req.body;
        
        if (!address) return res.status(400).json({ error: "Address required for share tracking" });

        // Calculate the hash of the submitted block
        const blockObj = require('./src/blockchain').Block;
        const tempBlock = new blockObj(block.timestamp, block.transactions, block.previousHash);
        tempBlock.nonce = block.nonce;
        const hash = tempBlock.calculateHash();

        // Check if it meets pool difficulty
        if (hash.substring(0, poolDifficulty) !== Array(poolDifficulty + 1).join('0')) {
            return res.status(400).json({ error: "Share does not meet pool difficulty", success: false });
        }

        // Valid share!
        if (!poolShares[address]) poolShares[address] = 0;
        poolShares[address]++;

        // Check if it ALSO meets network difficulty
        if (hash.substring(0, myCoin.difficulty) === Array(myCoin.difficulty + 1).join('0')) {
            // It's a full block!
            block.hash = hash;
            myCoin.submitMinedBlock(block);
            
            // Distribute rewards from pool to miners based on shares
            const totalShares = Object.values(poolShares).reduce((a, b) => a + b, 0);
            if (totalShares > 0) {
                for (const miner in poolShares) {
                    const minerShare = poolShares[miner];
                    const reward = (minerShare / totalShares) * myCoin.miningReward;
                    
                    if (reward > 0) {
                        const payoutTx = new Transaction(null, miner, parseFloat(reward.toFixed(4)));
                        myCoin.pendingTransactions.push(payoutTx);
                    }
                }
            }
            
            // Reset shares for next block
            poolShares = {};

            return res.json({ message: "Block found! Rewards distributed to mempool.", isBlock: true, success: true });
        } else {
            return res.json({ message: "Share accepted!", isBlock: false, success: true });
        }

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

const EC = require('elliptic').ec;
const ec = new EC('secp256k1');

// Generate some random keys for the network bots
const networkBots = Array.from({ length: 5 }).map(() => ec.genKeyPair());

// Fake transaction generator to populate the mempool and keep the network active
setInterval(() => {
    // Only add fake txs if mempool is not too big
    if (myCoin.pendingTransactions.length < 5) {
        const senderKey = networkBots[Math.floor(Math.random() * networkBots.length)];
        const receiverKey = networkBots[Math.floor(Math.random() * networkBots.length)];
        
        if (senderKey !== receiverKey) {
            const fakeAmount = Math.floor(Math.random() * 50) + 1;
            const tx = new Transaction(senderKey.getPublic('hex'), receiverKey.getPublic('hex'), fakeAmount);
            tx.signTransaction(senderKey);
            myCoin.pendingTransactions.push(tx);
        }
    }
}, 5000); // every 5 seconds

app.listen(port, () => {
    console.log(`🚀 Advanced Server running on http://localhost:${port}`);
});
