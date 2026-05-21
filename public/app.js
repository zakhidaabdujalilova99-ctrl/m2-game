document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const connectBtn = document.getElementById('connect-wallet-btn');
    const localWalletBtn = document.getElementById('local-wallet-btn');
    const walletStatus = document.getElementById('wallet-status');
    const addressDisplay = document.getElementById('address-display');
    const navItems = document.querySelectorAll('.nav-item');
    const tabContents = document.querySelectorAll('.tab-content');
    
    // Balances
    const m2BalanceEl = document.getElementById('m2-balance');
    const usdcBalanceEl = document.getElementById('usdt-balance');
    const mintOnChainBtn = document.getElementById('mint-onchain-btn');
    
    // Mining Engine
    const autoMineToggle = document.getElementById('auto-mine-toggle');
    const engineStatusText = document.getElementById('engine-status-text');
    const hashrateEl = document.getElementById('hashrate');
    const terminalLogs = document.getElementById('terminal-logs');
    const blocksContainer = document.getElementById('blocks-container');
    const difficultyEl = document.getElementById('network-difficulty');
    const targetEl = document.getElementById('network-target');

    // Swap
    const swapPay = document.getElementById('swap-pay');
    const swapReceive = document.getElementById('swap-receive');
    const swapBtn = document.getElementById('swap-btn');
    const swapStatus = document.getElementById('swap-status');

    // State
    let userAddress = null;
    let isMining = false;
    let hashrateCount = 0;
    let difficulty = 2;

    // Initialize
    init();

    async function init() {
        // Setup Tabs
        navItems.forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                navItems.forEach(n => n.classList.remove('active'));
                tabContents.forEach(t => t.classList.remove('active'));
                item.classList.add('active');
                document.getElementById(`tab-${item.dataset.tab}`).classList.add('active');
            });
        });

        // Swap Logic
        swapPay.addEventListener('input', () => {
            const val = parseFloat(swapPay.value);
            if (!isNaN(val) && val > 0) {
                swapReceive.value = (val / 10).toFixed(2);
            } else {
                swapReceive.value = '0';
            }
        });

        swapBtn.addEventListener('click', handleSwap);

        // Connect MetaMask
        connectBtn.addEventListener('click', connectMetaMask);

        // Connect Local Wallet
        localWalletBtn.addEventListener('click', () => {
            const randomAddr = "0x" + Array.from({length: 40}, () => Math.floor(Math.random() * 16).toString(16)).join('');
            handleAccountsChanged([randomAddr]);
        });

        // Smart Contract Minting (Ethers.js)
        mintOnChainBtn.addEventListener('click', mintToSmartContract);

        // Auto-Mine Toggle
        autoMineToggle.addEventListener('change', (e) => {
            if (!userAddress) {
                e.target.checked = false;
                logTerminal("ERROR: Connect wallet first!", "red");
                return;
            }
            isMining = e.target.checked;
            if (isMining) {
                engineStatusText.textContent = "ENGINE ONLINE";
                engineStatusText.className = "status-online";
                logTerminal("Mining Engine Started...");
                startMiningLoop();
            } else {
                engineStatusText.textContent = "ENGINE OFFLINE";
                engineStatusText.className = "status-offline";
                logTerminal("Mining Engine Stopped.");
                hashrateEl.textContent = "0";
            }
        });

        // Hashrate Calculator Loop
        setInterval(() => {
            if (isMining) {
                hashrateEl.textContent = hashrateCount;
                hashrateCount = 0;
            }
        }, 1000);

        // Auto-connect if already connected
        if (typeof window.ethereum !== 'undefined') {
            window.ethereum.request({ method: 'eth_accounts' }).then(accounts => {
                if (accounts.length > 0) {
                    handleAccountsChanged(accounts);
                }
            });
            window.ethereum.on('accountsChanged', handleAccountsChanged);
        } else {
            logTerminal("MetaMask not detected in browser.", "red");
        }

        fetchBlockchain();
        fetchDifficulty();
    }

    async function connectMetaMask() {
        if (typeof window.ethereum !== 'undefined') {
            try {
                const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
                handleAccountsChanged(accounts);
            } catch (error) {
                logTerminal("User rejected connection.", "red");
            }
        } else {
            alert("Please install MetaMask!");
        }
    }

    function handleAccountsChanged(accounts) {
        if (accounts.length === 0) {
            userAddress = null;
            connectBtn.classList.remove('hidden');
            localWalletBtn.classList.remove('hidden');
            walletStatus.classList.add('hidden');
            logTerminal("Wallet disconnected.");
        } else {
            userAddress = accounts[0];
            connectBtn.classList.add('hidden');
            localWalletBtn.classList.add('hidden');
            walletStatus.classList.remove('hidden');
            addressDisplay.textContent = userAddress.substring(0, 6) + '...' + userAddress.substring(userAddress.length - 4);
            logTerminal(`Connected to: ${userAddress}`);
            updateBalances();
        }
    }

    async function mintToSmartContract() {
        if (!userAddress) {
            alert("Please connect MetaMask first!");
            return;
        }

        if (typeof window.ethereum === 'undefined' || !window.ethereum.isMetaMask) {
            alert("MetaMask is required for Smart Contract interactions. Local wallets cannot sign on-chain transactions.");
            return;
        }

        try {
            logTerminal("Initializing Ethers.js provider...");
            const provider = new ethers.providers.Web3Provider(window.ethereum);
            const signer = provider.getSigner();

            logTerminal("Fetching M2Coin ABI...");
            const response = await fetch('/M2CoinABI.json');
            const abi = await response.json();

            // Placeholder contract address (since we haven't deployed to mainnet/testnet yet)
            const contractAddress = "0x000000000000000000000000000000000000dEaD"; 
            const contract = new ethers.Contract(contractAddress, abi, signer);

            const m2Bal = document.getElementById('m2-balance').textContent;
            if (parseFloat(m2Bal) <= 0) {
                alert("You need M2Coin balance to mint!");
                return;
            }

            logTerminal("Please confirm the transaction in MetaMask...");
            
            // Call the mint function on the smart contract
            // We multiply by 1e18 because decimals = 18 in the Solidity contract
            const amountToMint = ethers.utils.parseUnits(m2Bal.toString(), 18);
            
            // This will trigger the MetaMask popup
            const tx = await contract.mint(userAddress, amountToMint);
            
            logTerminal(`Transaction sent! TX Hash: <span class="log-hash">${tx.hash}</span>`);
            
            await tx.wait();
            logTerminal("Transaction confirmed on the blockchain!", "var(--secondary)");
            
        } catch (error) {
            console.error(error);
            // Ignore user rejection errors for clean logs
            if (error.code === 4001) {
                logTerminal("User rejected the transaction in MetaMask.", "red");
            } else {
                logTerminal(`Contract interaction failed: ${error.message.substring(0, 50)}...`, "red");
            }
        }
    }

    async function fetchDifficulty() {
        try {
            const res = await fetch('/api/difficulty');
            const data = await res.json();
            difficulty = data.difficulty;
            difficultyEl.textContent = difficulty;
            targetEl.textContent = Array(difficulty + 1).join('0') + '...';
        } catch(e) {}
    }

    async function updateBalances() {
        if (!userAddress) return;
        try {
            const res = await fetch('/api/balance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ address: userAddress })
            });
            const data = await res.json();
            m2BalanceEl.textContent = data.m2coin;
            usdtBalanceEl.textContent = data.usdt;
        } catch(e) {}
    }

    // Client-side Mining Logic
    async function startMiningLoop() {
        if (!isMining) return;
        
        try {
            logTerminal("Fetching mining job from node...");
            const res = await fetch('/api/mining-job', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ address: userAddress })
            });
            const job = await res.json();
            
            logTerminal(`Job received. Target difficulty: ${difficulty}`);
            
            // Start hashing asynchronously so we don't freeze the UI entirely
            await mineBlock(job);
            
        } catch (error) {
            logTerminal("Error fetching job: " + error.message, "red");
            if (isMining) setTimeout(startMiningLoop, 2000);
        }
    }

    async function mineBlock(block) {
        const target = Array(difficulty + 1).join('0');
        block.nonce = 0;
        
        logTerminal(`Start hashing Block [Prev: ${block.previousHash.substring(0,10)}...]`);
        
        // We use a small delay loop to prevent UI freezing
        const hashChunk = () => {
            return new Promise((resolve) => {
                let found = false;
                // Compute 1000 hashes per chunk
                for (let i = 0; i < 1000; i++) {
                    if (!isMining) { resolve(false); return; }
                    
                    const str = block.previousHash + block.timestamp + JSON.stringify(block.transactions) + block.nonce;
                    const hash = CryptoJS.SHA256(str).toString();
                    hashrateCount++;
                    
                    if (hash.substring(0, difficulty) === target) {
                        block.hash = hash;
                        found = true;
                        break;
                    }
                    block.nonce++;
                }
                
                // Occasional terminal log to look cool
                if (block.nonce % 5000 === 0 && isMining) {
                    const tempHash = CryptoJS.SHA256(block.previousHash + block.nonce).toString();
                    logTerminal(`<span class="log-hash">${tempHash}</span>`);
                }
                
                resolve(found);
            });
        };

        const executeMining = async () => {
            let solved = false;
            while (!solved && isMining) {
                solved = await hashChunk();
                // small delay to let UI render
                await new Promise(r => setTimeout(r, 0));
            }

            if (solved && isMining) {
                logTerminal(`Valid hash found: <span class="log-success">${block.hash}</span>`);
                logTerminal(`Submitting block to network...`);
                
                try {
                    const res = await fetch('/api/submit-block', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ block })
                    });
                    const result = await res.json();
                    
                    if (result.success) {
                        logTerminal("Block Accepted! +100 M2Coin Reward", "var(--secondary)");
                        updateBalances();
                        fetchBlockchain();
                    } else {
                        logTerminal("Block Rejected: " + result.error, "red");
                    }
                } catch(e) {
                    logTerminal("Network error submitting block.", "red");
                }
                
                // Immediately start next block
                if (isMining) {
                    setTimeout(startMiningLoop, 500);
                }
            }
        };

        executeMining();
    }

    async function handleSwap() {
        if (!userAddress) {
            alert("Connect MetaMask first!");
            return;
        }

        const amount = parseFloat(swapPay.value);
        if (isNaN(amount) || amount <= 0) return;

        swapBtn.disabled = true;
        swapBtn.textContent = "Processing...";
        swapStatus.textContent = "Initiating swap...";
        swapStatus.style.color = "var(--text-muted)";

        try {
            const res = await fetch('/api/swap', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ address: userAddress, amount })
            });
            const data = await res.json();

            if (res.ok) {
                swapStatus.textContent = "Swap Successful!";
                swapStatus.style.color = "var(--secondary)";
                swapPay.value = '';
                swapReceive.value = '';
                // Since swap adds a pending transaction, we need to mine a block to confirm it.
                // If auto-mining is on, it will happen soon.
                logTerminal(`Swap executed. ${amount} M2C sent to pool. Wait for next block to confirm balance.`);
                updateBalances();
            } else {
                swapStatus.textContent = data.error || "Swap Failed";
                swapStatus.style.color = "red";
            }
        } catch (e) {
            swapStatus.textContent = "Network Error";
            swapStatus.style.color = "red";
        }

        swapBtn.disabled = false;
        swapBtn.textContent = "Execute Swap";
        setTimeout(() => { swapStatus.textContent = ""; }, 5000);
    }

    async function fetchBlockchain() {
        try {
            const res = await fetch('/api/chain');
            const chain = await res.json();
            renderBlockchain(chain);
        } catch (e) {}
    }

    function renderBlockchain(chain) {
        blocksContainer.innerHTML = '';
        const displayChain = [...chain].reverse();

        displayChain.forEach((block, index) => {
            const blockIndex = chain.length - 1 - index;
            const blockEl = document.createElement('div');
            blockEl.className = 'block-card';
            
            const date = new Date(block.timestamp).toLocaleString();
            let txHtml = block.transactions.length === 0 ? 
                '<span class="tx-badge">Genesis Block</span>' : 
                `<span class="tx-badge">${block.transactions.length} Transactions</span>`;

            blockEl.innerHTML = `
                <div class="block-header">
                    <span class="block-index">Block #${blockIndex}</span>
                    <span class="block-time">${date}</span>
                </div>
                <div class="block-data"><span>Hash:</span> ${block.hash}</div>
                <div class="block-data"><span>Prev:</span> ${block.previousHash}</div>
                <div class="block-data"><span>Nonce:</span> ${block.nonce}</div>
                ${txHtml}
            `;
            blocksContainer.appendChild(blockEl);
        });
    }

    function logTerminal(msg, color = "var(--terminal-text)") {
        const line = document.createElement('div');
        line.innerHTML = `> <span style="color: ${color}">${msg}</span>`;
        terminalLogs.appendChild(line);
        terminalLogs.scrollTop = terminalLogs.scrollHeight;
        
        // keep only last 50 lines
        if (terminalLogs.childElementCount > 50) {
            terminalLogs.removeChild(terminalLogs.firstChild);
        }
    }
});
