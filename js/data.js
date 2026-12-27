/* ==========================================
   CSV DATA LOADER & PARSER
   ========================================== */

// CSV text to Array of Objects function (Comma & Quotes safe)
function parseCSV(csvText) {
    const lines = csvText.trim().split(/\r?\n/);
    if (lines.length < 2) return [];

    const headers = lines[0].split(',').map(h => h.trim());
    const result = [];

    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        // Regrex used to, not split String value with comma present inside the Quotes
        const values = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || [];
        // Simpla and safe split logic
        const rowValues = [];
        let current = '';
        let inQuotes = false;

        for (let char of line) {
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                rowValues.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }
        rowValues.push(current.trim());

        const obj = {};
        headers.forEach((header, index) => {
            let val = rowValues[index] || '';
            // Remove Quotes if present
            if (val.startsWith('"') && val.endsWith('"')) {
                val = val.slice(1, -1);
            }
            obj[header] = val;
        });
        result.push(obj);
    }
    return result;
}

// main function to load Settings and Products 
async function loadStoreData() {
    try {
        // 1. Settings CSV load (Adding timestamp to avoid Cache)
        const settingsRes = await fetch(`${SITE_CONFIG.settingsCsvPath}?t=${Date.now()}`);
        const settingsText = await settingsRes.text();
        const settingsData = parseCSV(settingsText);

        let discountPercent = 0;
        const discountRow = settingsData.find(row => row.key === 'discount_percent');
        if (discountRow) {
            discountPercent = parseFloat(discountRow.value) || 0;
        }

        // 2. Products CSV load
        const productsRes = await fetch(`${SITE_CONFIG.productsCsvPath}?t=${Date.now()}`);
        const productsText = await productsRes.text();
        const rawProducts = parseCSV(productsText);

        // 3. Calculating the Discount price
        const products = rawProducts.map(p => {
            const mrp = parseFloat(p.mrp) || 0;
            const discountedPrice = Math.round(mrp * (1 - discountPercent / 100));
            return {
                id: p.id,
                name: p.name,
                category: p.category,
                mrp: mrp,
                price: discountedPrice,
                available: p.available.toLowerCase() === 'yes',
                youtubeUrl: p.youtube_url || '',
                imageUrl: p.image_url || ''
            };
        });

        return { discountPercent, products };
    } catch (error) {
        console.error("Error loading CSV data:", error);
        return { discountPercent: 0, products: [] };
    }
}
