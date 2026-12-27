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
    const orderResult = document.getElementById("order-result");
    const orderStatus = document.getElementById("order-status");
    let downloadUrl;
    document.getElementById("whatsapp-btn").addEventListener("click", () => {
        document.getElementById("customer-form").hidden = false;
        orderResult.hidden = true;
        orderStatus.textContent = "";
        customerDialog.showModal();
    });
    document.getElementById("cancel-order").addEventListener("click", () => customerDialog.close());
    document.getElementById("close-order").addEventListener("click", () => customerDialog.close());
    const customerForm = document.getElementById("customer-form");
    const nameInput = document.getElementById("customer-name");
    const addressInput = document.getElementById("customer-address");
    const mobileInput = document.getElementById("customer-mobile");

    [nameInput, addressInput, mobileInput].forEach(input => {
        input.addEventListener("input", () => input.setCustomValidity(""));
    });

    customerForm.addEventListener("submit", async event => {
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

        const submitButton = customerForm.querySelector('button[type="submit"]');
        if (submitButton.disabled) return;
        submitButton.disabled = true;
        orderStatus.textContent = "Preparing your Purchase Order PDF...";
        try {
            const order = createOrderSnapshot(customer, allProducts, cart);
            const pdf = await createPurchaseOrderPdf(order);
            const nextDownloadUrl = URL.createObjectURL(pdf);
            if (downloadUrl) URL.revokeObjectURL(downloadUrl);
            downloadUrl = nextDownloadUrl;
            const download = document.getElementById("order-download");
            download.href = downloadUrl;
            download.download = `Purchase-Order-${order.reference}.pdf`;
            document.getElementById("order-whatsapp").href = createWhatsAppOrderUrl(order);
            customerForm.hidden = true;
            orderResult.hidden = false;
            orderStatus.textContent = "PDF prepared. Your browser may download it or show a preview. Save it before attaching it in WhatsApp.";
            download.click();
        } catch (error) {
            console.error("Purchase Order PDF generation failed:", error);
            orderStatus.textContent = "Could not prepare the PDF. Please check your connection and try again. Your cart has not been changed.";
        } finally {
            submitButton.disabled = false;
        }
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

        card.innerHTML = `
            <div class="product-info">
                <h3></h3>
                <div class="product-category"></div>
                <div class="price-row">
                    <span class="mrp"></span>
                    <span class="offer-price"></span>
                </div>
            </div>
        `;
        card.querySelector("h3").textContent = p.name;
        card.querySelector(".product-category").textContent = p.category;
        card.querySelector(".mrp").textContent = `${SITE_CONFIG.currency}${p.mrp}`;
        card.querySelector(".offer-price").textContent = `${SITE_CONFIG.currency}${p.price}`;

        if (p.imageUrl) {
            const image = document.createElement("img");
            image.src = p.imageUrl;
            image.alt = p.name;
            image.className = "product-image";
            image.width = 80;
            image.height = 80;
            image.loading = "lazy";
            image.decoding = "async";
            image.addEventListener("error", () => {
                console.error("Could not load product image:", p.id);
                image.remove();
                card.classList.remove("has-image");
            });
            card.classList.add("has-image");
            card.prepend(image);
        }

        if (p.youtubeUrl) {
            let demoUrl;
            try {
                demoUrl = new URL(p.youtubeUrl);
            } catch (error) {
                if (!(error instanceof TypeError)) throw error;
                console.error("Invalid demo URL for product:", p.id);
            }
            if (demoUrl) {
                const allowedHosts = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"];
                if (demoUrl.protocol === "https:" && allowedHosts.includes(demoUrl.hostname)
                    && !demoUrl.username && !demoUrl.password && !demoUrl.port) {
                    const link = document.createElement("a");
                    link.href = demoUrl.href;
                    link.target = "_blank";
                    link.rel = "noopener";
                    link.className = "demo-link";
                    link.textContent = "Watch Demo";
                    card.querySelector(".product-info").appendChild(link);
                } else {
                    console.error("Unsafe demo URL for product:", p.id);
                }
            }
        }

        if (p.available) {
            const controls = document.createElement("div");
            controls.className = "qty-controls";
            controls.innerHTML = `
                <button class="qty-btn" type="button">-</button>
                <input class="qty-value" type="text" inputmode="numeric" pattern="[0-9]+"
                       title="Enter a whole number from 0 to 1000">
                <button class="qty-btn" type="button">+</button>
            `;
            const input = controls.querySelector("input");
            input.id = `qty-${p.id}`;
            input.value = qty;
            input.setAttribute("aria-label", `Quantity for product ${p.id}`);
            input.addEventListener("input", () => setQty(p.id, input));
            input.addEventListener("blur", () => updateQty(p.id, 0));
            const buttons = controls.querySelectorAll("button");
            buttons[0].addEventListener("click", () => updateQty(p.id, -1));
            buttons[1].addEventListener("click", () => updateQty(p.id, 1));
            card.appendChild(controls);
        } else {
            const label = document.createElement("span");
            label.className = "stock-label";
            label.textContent = "Out of Stock";
            card.appendChild(label);
        }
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

