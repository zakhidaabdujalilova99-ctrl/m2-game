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
    const manualMineBtn = document.getElementById('manual-mine-btn');
    const engineStatusText = document.getElementById('engine-status-text');
    const hashrateEl = document.getElementById('hashrate');
    const terminalLogs = document.getElementById('terminal-logs');
    const blocksContainer = document.getElementById('blocks-container');
    const mempoolContainer = document.getElementById('mempool-container');
    const poolStatsContainer = document.getElementById('pool-stats'); // new UI element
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
    let currentPoolDifficulty = 3;
    let currentNetworkDifficulty = 4;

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
                engineStatusText.textContent = "ENGINE ONLINE (AUTO)";
                engineStatusText.className = "status-online";
                manualMineBtn.disabled = true;
                logTerminal("Auto-Mining Engine Started...");
                startMiningLoop();
            } else {
                engineStatusText.textContent = "ENGINE OFFLINE";
                engineStatusText.className = "status-offline";
                manualMineBtn.disabled = false;
                logTerminal("Auto-Mining Engine Stopped.");
                hashrateEl.textContent = "0";
            }
        });

        // Manual Mine Button
        manualMineBtn.addEventListener('click', async () => {
            if (!userAddress) {
                logTerminal("ERROR: Connect wallet first!", "red");
                alert("Avval hamyonga ulaning!");
                return;
            }
            if (isMining) {
                logTerminal("Avval Auto-mine ni o'chiring!", "red");
                return;
            }
            manualMineBtn.disabled = true;
            manualMineBtn.textContent = "⛏️ Mining...";
            engineStatusText.textContent = "MINING BLOCK...";
            engineStatusText.className = "status-online";
            
            // Temporary set isMining to true to reuse the hash logic
            isMining = true;
            logTerminal("Manual mining started...");
            
            await startMiningLoop(true); // pass true for manual mode (one-time)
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
        fetchMempool();
        fetchPoolInfo();
        
        // Auto-refresh mempool and pool info every 2 seconds
        setInterval(() => {
            fetchMempool();
            fetchPoolInfo();
        }, 2000);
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

    async function fetchPoolInfo() {
        try {
            const res = await fetch('/api/pool/info');
            const info = await res.json();
            currentNetworkDifficulty = info.networkDifficulty;
            currentPoolDifficulty = info.poolDifficulty;
            
            difficultyEl.textContent = info.networkDifficulty;
            targetEl.textContent = Array(info.networkDifficulty + 1).join('0') + '...';
            
            if (poolStatsContainer) {
                const userShares = info.poolShares[userAddress] || 0;
                poolStatsContainer.innerHTML = `
                    <div style="display: flex; justify-content: space-between; font-size: 0.8rem; margin-top: 10px; color: var(--text-muted);">
                        <span>Pool Miners: <b>${info.connectedMiners}</b></span>
                        <span>Your Shares: <b style="color: var(--primary)">${userShares}</b></span>
                        <span>Pool Target: <b>${info.poolDifficulty} zeroes</b></span>
                    </div>
                `;
            }
        } catch (e) {}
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

    // sha256 wrapper using CryptoJS (loaded via CDN in index.html)
    function sha256(data) {
        return CryptoJS.SHA256(data).toString();
    }

    // Pool UI helpers
    const poolStatusDot   = document.getElementById('pool-status-dot');
    const poolTargetEl    = document.getElementById('pool-target');
    const poolNetDiffEl   = document.getElementById('pool-net-difficulty');
    const poolMySharesEl  = document.getElementById('pool-my-shares');
    const poolMinersEl    = document.getElementById('pool-miners');
    const poolProgressBar = document.getElementById('pool-progress-bar');
    const poolNonceEl     = document.getElementById('pool-nonce');
    const poolCurrentHash = document.getElementById('pool-current-hash');
    const poolShareFeed   = document.getElementById('pool-share-feed');

    let myShares = 0;

    function addShareFeedEntry(text, color = '#10b981') {
        if (!poolShareFeed) return;
        const el = document.createElement('div');
        el.style.color = color;
        const time = new Date().toLocaleTimeString();
        el.textContent = `[${time}] ${text}`;
        poolShareFeed.insertBefore(el, poolShareFeed.firstChild);
        while (poolShareFeed.children.length > 20) {
            poolShareFeed.removeChild(poolShareFeed.lastChild);
        }
    }

    function setPoolOnline(on) {
        if (!poolStatusDot) return;
        poolStatusDot.textContent = on ? '● ONLINE' : '● OFFLINE';
        poolStatusDot.style.color = on ? '#10b981' : '#6b7280';
        poolStatusDot.style.background = on ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.06)';
    }

    // Client-side Pool Mining Logic
    async function startMiningLoop(isManual = false) {
        if (!isMining && !isManual) return;

        try {
            const res = await fetch('/api/pool/job', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ address: userAddress })
            });
            const data = await res.json();
            const job = data.job;
            currentPoolDifficulty = data.poolDifficulty;

            setPoolOnline(true);
            if (poolTargetEl)   poolTargetEl.textContent   = Array(currentPoolDifficulty + 1).join('0') + '...';
            if (poolNetDiffEl)  poolNetDiffEl.textContent  = currentNetworkDifficulty;

            logTerminal(`Pool job: prev=${job.previousHash.substring(0,8)}...  pool-target=${currentPoolDifficulty}`, 'var(--primary)');
            addShareFeedEntry(`New job received, prev: ${job.previousHash.substring(0,10)}...`, '#60a5fa');

            await mineBlock(job, isManual);

        } catch (error) {
            logTerminal('Pool connection error: ' + error.message, 'red');
            setPoolOnline(false);
            if (isMining && !isManual) setTimeout(startMiningLoop, 3000);
            if (isManual) resetManualMining();
        }
    }

    function resetManualMining() {
        isMining = autoMineToggle.checked;
        manualMineBtn.disabled = false;
        manualMineBtn.textContent = '⛏️ Mine Block';
        if (!isMining) {
            engineStatusText.textContent = 'ENGINE OFFLINE';
            engineStatusText.className = 'status-offline';
            hashrateEl.textContent = '0';
            setPoolOnline(false);
        } else {
            engineStatusText.textContent = 'ENGINE ONLINE (AUTO)';
        }
    }

    async function mineBlock(block, isManual = false) {
        const poolTarget = Array(currentPoolDifficulty + 1).join('0');
        block.nonce = 0;

        return new Promise((resolve) => {
            const CHUNK = 500; // hashes per frame — controls speed (higher = faster)

            function doChunk() {
                if (!isMining && !isManual) { resolve(); return; }

                for (let i = 0; i < CHUNK; i++) {
                    block.nonce++;
                    const raw = block.previousHash + block.timestamp +
                                JSON.stringify(block.transactions) + block.nonce;
                    const hash = sha256(raw);
                    hashrateCount++;

                    // Update pool UI every 200 nonces
                    if (block.nonce % 200 === 0) {
                        if (poolNonceEl)     poolNonceEl.textContent     = block.nonce.toLocaleString();
                        if (poolCurrentHash) poolCurrentHash.textContent = hash.substring(0, 16) + '...';
                        // Animate progress bar 0–100 cycling
                        if (poolProgressBar) {
                            const pct = (block.nonce % 10000) / 100;
                            poolProgressBar.style.width = pct + '%';
                        }
                    }

                    if (hash.substring(0, currentPoolDifficulty) === poolTarget) {
                        // Valid share found!
                        if (poolProgressBar) poolProgressBar.style.width = '100%';
                        if (poolNonceEl)     poolNonceEl.textContent     = block.nonce.toLocaleString();
                        if (poolCurrentHash) poolCurrentHash.textContent = hash.substring(0, 20) + '...';

                        logTerminal('✔ Valid share: ' + hash.substring(0, 20) + '...', 'var(--secondary)');
                        addShareFeedEntry('Share: ' + hash.substring(0, 20) + '...  ✔');

                        // Submit share async, then restart loop
                        submitShare(block, hash, isManual).then(resolve);
                        return;
                    }
                }

                // Yield to browser, continue next frame
                requestAnimationFrame(doChunk);
            }

            requestAnimationFrame(doChunk);
        });
    }

    async function submitShare(block, hash, isManual) {
        try {
            const res = await fetch('/api/pool/submit-share', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ block, address: userAddress })
            });
            const result = await res.json();

            if (result.success) {
                myShares++;
                if (poolMySharesEl) poolMySharesEl.textContent = myShares;

                if (result.isBlock) {
                    logTerminal('🚀 BLOCK FOUND! Reward distributed to pool miners!', 'var(--secondary)');
                    addShareFeedEntry('🏆 BLOCK FOUND! Rewards distributed!', '#f59e0b');
                    updateBalances();
                    fetchBlockchain();
                    myShares = 0;
                    if (poolMySharesEl) poolMySharesEl.textContent = '0';
                } else {
                    logTerminal('Share accepted ✔ (+1)', 'var(--primary)');
                }
                fetchMempool();
                fetchPoolInfo();
            } else {
                logTerminal('Share rejected: ' + result.error, 'red');
                addShareFeedEntry('✗ Share rejected: ' + result.error, '#ef4444');
            }
        } catch (err) {
            logTerminal('Network error submitting share.', 'red');
        }

        // Continue mining
        if (isMining && !isManual) {
            setTimeout(() => startMiningLoop(false), 300);
        } else if (isManual) {
            resetManualMining();
        }
    }

    async function handleSwap() {
        if (!userAddress) {
            alert("Avval MetaMask yoki Local Wallet ga ulaning!");
            return;
        }

        const amount = parseFloat(swapPay.value);
        if (isNaN(amount) || amount <= 0) {
            swapStatus.textContent = "❌ Miqdorni to'g'ri kiriting!";
            swapStatus.style.color = "red";
            return;
        }

        // Check current balance first
        let currentM2Balance = 0;
        try {
            const balRes = await fetch('/api/balance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ address: userAddress })
            });
            const balData = await balRes.json();
            currentM2Balance = parseFloat(balData.m2coin) || 0;
        } catch(e) {}

        if (currentM2Balance < amount) {
            swapStatus.textContent = `❌ Yetarli M2Coin yo'q! Balans: ${currentM2Balance} M2C`;
            swapStatus.style.color = "red";
            logTerminal(`❌ Balans yetarli emas: ${currentM2Balance} M2C`, "red");
            setTimeout(() => { swapStatus.textContent = ""; }, 5000);
            return;
        }

        swapBtn.disabled = true;
        swapBtn.textContent = "⏳ Kutilmoqda...";

        // === MetaMask Approval ===
        if (typeof window.ethereum !== 'undefined' && window.ethereum.isMetaMask) {
            try {
                logTerminal("🦊 MetaMask ga o'tilmoqda — tasdiqlang...");
                swapStatus.textContent = "🦊 MetaMask da tasdiqlang...";
                swapStatus.style.color = "var(--primary)";

                const usdtAmount = (amount / 10).toFixed(2);
                const swapMessage = `M2Miner DEX — Swap Tasdiqi

${amount} M2Coin → ${usdtAmount} USDT

Wallet: ${userAddress.substring(0,10)}...
Kurs: 10 M2C = 1 USDT
Vaqt: ${new Date().toLocaleString()}

Tasdiqlash uchun Sign bosing.`;

                // Opens MetaMask popup — user clicks "Sign" to approve
                await window.ethereum.request({
                    method: 'personal_sign',
                    params: [swapMessage, userAddress]
                });

                // User approved — now execute swap
                logTerminal(`✅ MetaMask tasdiqladi! Swap bajarilmoqda...`, "var(--secondary)");
                swapStatus.textContent = "✅ Tasdiqlandi! Swap bajarilmoqda...";
                swapStatus.style.color = "var(--secondary)";

                await doSwap(amount);

            } catch (error) {
                if (error.code === 4001) {
                    logTerminal("❌ MetaMask da rad etildi (Sign berilmadi).", "red");
                    swapStatus.textContent = "❌ MetaMask da rad etildi!";
                } else {
                    logTerminal("⚠️ MetaMask xatosi: " + error.message.substring(0, 60), "red");
                    swapStatus.textContent = "❌ Xato yuz berdi!";
                }
                swapStatus.style.color = "red";
                swapBtn.disabled = false;
                swapBtn.textContent = "Execute Swap";
                setTimeout(() => { swapStatus.textContent = ""; }, 5000);
                return;
            }
        } else {
            // Local wallet — swap directly
            logTerminal("🔑 Local wallet bilan swap bajarilmoqda...");
            await doSwap(amount);
        }

        swapBtn.disabled = false;
        swapBtn.textContent = "Execute Swap";
        setTimeout(() => { swapStatus.textContent = ""; }, 6000);
    }

    async function doSwap(amount) {
        try {
            const res = await fetch('/api/swap', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ address: userAddress, amount })
            });
            const data = await res.json();

            if (res.ok) {
                const usdtGot = (amount / 10).toFixed(2);

                // ✅ Directly update USDT balance from server response
                const newUsdt = data.usdt !== undefined ? data.usdt : parseFloat(usdcBalanceEl.textContent || 0) + parseFloat(usdtGot);
                usdcBalanceEl.textContent = parseFloat(newUsdt).toFixed(2);

                swapStatus.textContent = `✅ +${usdtGot} USDT qo'shildi!`;
                swapStatus.style.color = "var(--secondary)";
                swapPay.value = '';
                swapReceive.value = '';

                logTerminal(`🎉 Swap muvaffaqiyatli! ${amount} M2C → ${usdtGot} USDT`, "var(--secondary)");
                logTerminal(`💰 USDT Balans: ${parseFloat(newUsdt).toFixed(2)} USDT`);
                logTerminal(`📦 M2Coin ayirilishi uchun blok mine qilinishi kerak...`);

                fetchMempool();
                // Also refresh all balances from server
                setTimeout(() => updateBalances(), 500);
            } else {
                swapStatus.textContent = "❌ " + (data.error || "Swap muvaffaqiyatsiz");
                swapStatus.style.color = "red";
                logTerminal("❌ Swap xatosi: " + (data.error || "Server xatosi"), "red");
            }
        } catch (e) {
            swapStatus.textContent = "❌ Tarmoq xatosi!";
            swapStatus.style.color = "red";
            logTerminal("❌ Server bilan bog'lanishda xato!", "red");
        }
    }

    async function fetchBlockchain() {
        try {
            const res = await fetch('/api/chain');
            const chain = await res.json();
            renderBlockchain(chain);
        } catch (e) {}
    }

    async function fetchMempool() {
        try {
            const res = await fetch('/api/mempool');
            const pool = await res.json();
            renderMempool(pool);
        } catch (e) {}
    }

    function generateTxHtml(tx) {
        if (!tx.fromAddress) {
            return `
                <div class="tx-item tx-reward">
                    <div><span>System Reward:</span> +${tx.amount} M2C</div>
                    <div><span>To:</span> ${tx.toAddress.substring(0,20)}...</div>
                </div>
            `;
        } else if (tx.amount < 0) {
            return `
                <div class="tx-item tx-burn">
                    <div><span>Swap/Burn:</span> ${tx.amount} M2C</div>
                    <div><span>From:</span> ${tx.toAddress.substring(0,20)}...</div>
                </div>
            `;
        } else {
            return `
                <div class="tx-item">
                    <div><span>Transfer:</span> ${tx.amount} M2C</div>
                    <div><span>From:</span> ${tx.fromAddress.substring(0,20)}...</div>
                    <div><span>To:</span> ${tx.toAddress.substring(0,20)}...</div>
                </div>
            `;
        }
    }

    function renderMempool(pool) {
        if (!pool || pool.length === 0) {
            mempoolContainer.innerHTML = '<div class="text-muted" style="text-align: center; margin-top: 1rem; font-size: 0.8rem;">Mempool empty</div>';
            return;
        }

        let html = '<div class="tx-list">';
        pool.forEach(tx => {
            html += generateTxHtml(tx);
        });
        html += '</div>';
        mempoolContainer.innerHTML = html;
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

            if (block.transactions.length > 0) {
                txHtml += '<div class="tx-list">';
                block.transactions.forEach(tx => {
                    txHtml += generateTxHtml(tx);
                });
                txHtml += '</div>';
            }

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
