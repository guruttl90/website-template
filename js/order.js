let orderFont;

function createOrderSnapshot(customer, products, quantities) {
    const items = [];
    for (const [id, quantity] of Object.entries(quantities)) {
        const product = products.find(p => p.id === id);
        if (product && quantity > 0) {
            items.push({
                name: product.name,
                price: product.price,
                quantity,
                total: product.price * quantity
            });
        }
    }
    if (!items.length) throw new Error("Select at least one product before creating an order.");
    const timestamp = new Date();
    const random = crypto.getRandomValues(new Uint32Array(2));
    return {
        reference: `PO-${timestamp.getTime()}-${Array.from(random, value => value.toString(16).padStart(8, "0")).join("")}`,
        date: timestamp.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST",
        shopName: SITE_CONFIG.shopName,
        currency: SITE_CONFIG.currency,
        customer: { ...customer },
        items,
        totalItems: items.reduce((sum, item) => sum + item.quantity, 0),
        totalPrice: items.reduce((sum, item) => sum + item.total, 0)
    };
}

async function createPurchaseOrderPdf(order) {
    if (!window.jspdf || typeof window.jspdf.jsPDF !== "function") {
        throw new Error("PDF library is unavailable. Reload the page and try again.");
    }
    if (!orderFont) {
        const response = await fetch("assets/vendor/NotoSans-Regular.ttf");
        if (!response.ok) throw new Error("Could not load the PDF font. Please try again.");
        const bytes = new Uint8Array(await response.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 8192) {
            binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        }
        orderFont = btoa(binary);
    }
    const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
    if (typeof doc.autoTable !== "function") {
        throw new Error("PDF table library is unavailable. Reload the page and try again.");
    }
    doc.addFileToVFS("NotoSans-Regular.ttf", orderFont);
    doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
    doc.setFont("NotoSans", "normal");
    doc.setProperties({ title: `Purchase Order ${order.reference}`, author: order.shopName });

    const theme = getComputedStyle(document.documentElement);
    const primary = theme.getPropertyValue("--primary-color").trim();
    const background = theme.getPropertyValue("--bg-color").trim();
    const text = theme.getPropertyValue("--text-main").trim();
    const width = doc.internal.pageSize.getWidth();
    const height = doc.internal.pageSize.getHeight();
    doc.setFontSize(14);
    const shopLines = doc.splitTextToSize(order.shopName, width - 28);
    const top = 34 + shopLines.length * 6;
    const options = {
        margin: { top, bottom: 20, left: 14, right: 14 },
        styles: { font: "NotoSans", fontStyle: "normal", fontSize: 9, cellPadding: 3, textColor: text, overflow: "linebreak" },
        headStyles: { fillColor: primary, textColor: "#ffffff", fontStyle: "normal" },
        alternateRowStyles: { fillColor: background }
    };

    doc.autoTable({
        ...options,
        startY: top,
        theme: "plain",
        body: [
            [`Name: ${order.customer.name}`],
            [`Address: ${order.customer.address}`],
            [`Mobile: ${order.customer.mobile}`]
        ]
    });
    let nextY = doc.lastAutoTable.finalY + 8;
    if (nextY > height - 40) {
        doc.addPage();
        nextY = top;
    }
    doc.autoTable({
        ...options,
        startY: nextY,
        head: [["No.", "Product", "Unit price", "Qty", "Line total"]],
        body: order.items.map((item, index) => [
            index + 1, item.name, `${order.currency}${item.price}`, item.quantity, `${order.currency}${item.total}`
        ]),
        showHead: "everyPage",
        rowPageBreak: "avoid",
        columnStyles: {
            0: { cellWidth: 12 },
            1: { cellWidth: 83 },
            2: { cellWidth: 32, halign: "right" },
            3: { cellWidth: 20, halign: "right" },
            4: { cellWidth: 35, halign: "right" }
        }
    });
    nextY = doc.lastAutoTable.finalY + 8;
    if (nextY > height - 40) {
        doc.addPage();
        nextY = top;
    }
    doc.autoTable({
        ...options,
        startY: nextY,
        theme: "plain",
        body: [
            [`Total quantity: ${order.totalItems}`],
            [`Total amount: ${order.currency}${order.totalPrice}`],
            ["Order subject to shop confirmation. This document is not a payment receipt."]
        ]
    });

    const pages = doc.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
        doc.setPage(page);
        doc.setTextColor(primary);
        doc.setFontSize(16);
        doc.text("Purchase Order", 14, 15);
        doc.setFontSize(14);
        doc.text(shopLines, 14, 23);
        doc.setTextColor(text);
        doc.setFontSize(8);
        doc.text(`Reference: ${order.reference}`, 14, top - 10);
        doc.text(`Date: ${order.date}`, 14, top - 5);
        doc.text(`Page ${page} of ${pages}`, width - 14, height - 10, { align: "right" });
    }
    return doc.output("blob");
}

function createWhatsAppOrderUrl(order) {
    const message = `*New Order - ${order.shopName}*\n`
        + `Reference: ${order.reference}\n`
        + `Name: ${order.customer.name}\n`
        + `Total Items: ${order.totalItems}\n`
        + `Total Amount: ${order.currency}${order.totalPrice}\n`
        + "I will attach the Purchase Order PDF. Please confirm the order.";
    return `https://wa.me/${SITE_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
}
