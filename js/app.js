/* ==========================================
   MAIN APPLICATION LOGIC (UI, Search, Cart)
   ========================================== */

let allProducts = [];
let cart = {}; // { productId: quantity }

// 1. App Start
document.addEventListener("DOMContentLoaded", async () => {
    // Template Header Setup
    document.title = SITE_CONFIG.shopName;
    document.getElementById("shop-name").textContent = SITE_CONFIG.shopName;
    document.getElementById("shop-tagline").textContent = SITE_CONFIG.tagline;

    // Load CSV Data
    const storeData = await loadStoreData();
    allProducts = storeData.products;

    // Show Discount Badge
    if (storeData.discountPercent > 0) {
        const badge = document.getElementById("discount-badge");
        badge.textContent = `Flat ${storeData.discountPercent}% Discount!`;
        badge.style.display = "inline-block";
    }

    populateCategories(allProducts);
    renderProducts(allProducts);

    // Search & Filter Events
    document.getElementById("search-input").addEventListener("input", filterProducts);
    document.getElementById("category-filter").addEventListener("change", filterProducts);
    const customerDialog = document.getElementById("customer-dialog");
    document.getElementById("whatsapp-btn").addEventListener("click", () => customerDialog.showModal());
    document.getElementById("cancel-order").addEventListener("click", () => customerDialog.close());
    const customerForm = document.getElementById("customer-form");
    const nameInput = document.getElementById("customer-name");
    const addressInput = document.getElementById("customer-address");
    const mobileInput = document.getElementById("customer-mobile");

    [nameInput, addressInput, mobileInput].forEach(input => {
        input.addEventListener("input", () => input.setCustomValidity(""));
    });

    customerForm.addEventListener("submit", event => {
        event.preventDefault();
        const customer = {
            name: nameInput.value.trim(),
            address: addressInput.value.trim(),
            mobile: mobileInput.value.trim()
        };

        nameInput.setCustomValidity(customer.name ? "" : "Enter your name.");
        addressInput.setCustomValidity(customer.address ? "" : "Enter your address.");
        mobileInput.setCustomValidity(/^[6-9][0-9]{9}$/.test(customer.mobile)
            ? "" : "Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.");
        if (!customerForm.reportValidity()) return;

        sendWhatsAppOrder(customer);
        customerDialog.close();
    });
});

// 2. Filling Category Dropdown
function populateCategories(products) {
    const categories = [...new Set(products.map(p => p.category))].filter(Boolean);
    const select = document.getElementById("category-filter");
    categories.forEach(cat => {
        const option = document.createElement("option");
        option.value = cat;
        option.textContent = cat;
        select.appendChild(option);
    });
}

// 3. Instant Search & Category Filter
function filterProducts() {
    const searchText = document.getElementById("search-input").value.toLowerCase().trim();
    const selectedCat = document.getElementById("category-filter").value;

    const filtered = allProducts.filter(p => {
        const matchesSearch = p.name.toLowerCase().includes(searchText);
        const matchesCat = selectedCat === "ALL" || p.category === selectedCat;
        return matchesSearch && matchesCat;
    });

    renderProducts(filtered);
}

// 4. Display Product List
function renderProducts(products) {
    const container = document.getElementById("product-list");
    container.innerHTML = "";

    if (products.length === 0) {
        container.innerHTML = `<p class="loading-text">No crackers found matching your search.</p>`;
        return;
    }

    products.forEach(p => {
        const qty = cart[p.id] || 0;
        const card = document.createElement("div");
        card.className = `product-card ${!p.available ? 'out-of-stock' : ''}`;

        const youtubeHtml = p.youtubeUrl 
            ? `<a href="${p.youtubeUrl}" target="_blank" rel="noopener" class="demo-link">▶ Watch Demo</a>` 
            : '';

        const actionHtml = p.available 
            ? `<div class="qty-controls">
                   <button class="qty-btn" onclick="updateQty('${p.id}', -1)">-</button>
                   <input class="qty-value" id="qty-${p.id}" type="text" inputmode="numeric" pattern="[0-9]+" value="${qty}"
                          aria-label="Quantity for product ${p.id}" title="Enter a whole number from 0 to 1000"
                          oninput="setQty('${p.id}', this)" onblur="updateQty('${p.id}', 0)">
                   <button class="qty-btn" onclick="updateQty('${p.id}', 1)">+</button>
               </div>`
            : `<span class="stock-label">Out of Stock</span>`;

        card.innerHTML = `
            <div class="product-info">
                <h3>${p.name}</h3>
                <div class="product-category">${p.category}</div>
                <div class="price-row">
                    <span class="mrp">${SITE_CONFIG.currency}${p.mrp}</span>
                    <span class="offer-price">${SITE_CONFIG.currency}${p.price}</span>
                </div>
                ${youtubeHtml}
            </div>
            ${actionHtml}
        `;
        container.appendChild(card);
    });
}

// 5. Quantity Update & Total Calculation
function setQty(productId, input) {
    const value = input.value;
    if (!/^\d*$/.test(value) || Number(value) > 1000) {
        input.setCustomValidity("Enter a whole number from 0 to 1000.");
        input.reportValidity();
        input.value = cart[productId] || 0;
        input.setCustomValidity("");
        return;
    }

    updateQty(productId, Number(value) - (cart[productId] || 0));
    if (value === "") input.value = "";
}

function updateQty(productId, change) {
    const currentQty = cart[productId] || 0;
    const newQty = Math.min(1000, Math.max(0, currentQty + change));

    if (newQty === 0) {
        delete cart[productId];
    } else {
        cart[productId] = newQty;
    }

    const qtyEl = document.getElementById(`qty-${productId}`);
    if (qtyEl) qtyEl.value = newQty;

    updateCartBar();
}

function updateCartBar() {
    let totalItems = 0;
    let totalPrice = 0;

    for (const [id, qty] of Object.entries(cart)) {
        const product = allProducts.find(p => p.id === id);
        if (product) {
            totalItems += qty;
            totalPrice += product.price * qty;
        }
    }

    document.getElementById("total-items").textContent = `${totalItems} Item${totalItems !== 1 ? 's' : ''}`;
    document.getElementById("total-price").textContent = `${SITE_CONFIG.currency}${totalPrice}`;
    document.getElementById("whatsapp-btn").disabled = totalItems === 0;
}

// 6. WhatsApp Order Export
function sendWhatsAppOrder(customer) {
    let message = `*New Order - ${SITE_CONFIG.shopName}*\n`;
    message += `*Name:* ${customer.name}\n`;
    message += `*Address:* ${customer.address}\n`;
    message += `*Mobile:* ${customer.mobile}\n`;
    message += `--------------------------------\n`;

    let totalItems = 0;
    let totalPrice = 0;
    let index = 1;

    for (const [id, qty] of Object.entries(cart)) {
        const product = allProducts.find(p => p.id === id);
        if (product && qty > 0) {
            const subTotal = product.price * qty;
            message += `${index}. ${product.name} x ${qty} = ${SITE_CONFIG.currency}${subTotal}\n`;
            totalItems += qty;
            totalPrice += subTotal;
            index++;
        }
    }

    message += `--------------------------------\n`;
    message += `*Total Items:* ${totalItems}\n`;
    message += `*Total Amount:* ${SITE_CONFIG.currency}${totalPrice}\n`;

    // Creating URL encode WhatsApp link
    const encodedMessage = encodeURIComponent(message);
    const whatsappUrl = `https://wa.me/${SITE_CONFIG.whatsappNumber}?text=${encodedMessage}`;

    window.open(whatsappUrl, "_blank");
}
