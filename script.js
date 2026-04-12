// 1. إعداد الاتصال بقاعدة البيانات كاملة
var firebaseConfig = { 
    apiKey: "AIzaSyCOJPp61xQjNJfk68MEms20XEmaIajKJvY", 
    authDomain: "bahraindelivery-2be5f.firebaseapp.com",
    databaseURL: "https://bahraindelivery-2be5f-default-rtdb.firebaseio.com/",
    projectId: "bahraindelivery-2be5f",
    storageBucket: "bahraindelivery-2be5f.firebasestorage.app",
    messagingSenderId: "1067476878954",
    appId: "1:1067476878954:web:096eaea397030df494ac13"
};

if (!firebase.apps.length) { firebase.initializeApp(firebaseConfig); }
var db = firebase.database();

var globalOrders = [];
var globalDrivers = [];
var globalUsers = [];
var globalLogs = []; 
var globalComplaints = []; 
var globalWalletLogs = []; 
var currentAdminPhone = null; 
var currentAdminName = null; 

var sessionUnlocks = {
    logs: false,   
    bank: false,   
    wallet: false, 
    user_wallet: false 
};

// إعداد تبويبات التحصيل
var currentColTab = 'pending';
window.switchColTab = function(tab) {
    currentColTab = tab;
    document.getElementById('col-tab-pending').classList.remove('active');
    document.getElementById('col-tab-settled').classList.remove('active');
    document.getElementById('col-tab-' + tab).classList.add('active');

    document.getElementById('list-collections-pending').style.display = (tab === 'pending') ? 'block' : 'none';
    document.getElementById('list-collections-settled').style.display = (tab === 'settled') ? 'block' : 'none';
};

// --- نظام الوقت ---
function formatTimeFlip(timestamp) {
    if (!timestamp) return "غير متوفر";
    var date = new Date(timestamp);
    var utc = date.getTime() + (date.getTimezoneOffset() * 60000);
    var bhDate = new Date(utc + (3600000 * 3)); 
    var timeStr = bhDate.toLocaleString('en-US', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });

    if (timeStr.includes('AM')) timeStr = timeStr.replace('AM', 'PM');
    else if (timeStr.includes('PM')) timeStr = timeStr.replace('PM', 'AM');
    else if (timeStr.includes('am')) timeStr = timeStr.replace('am', 'PM');
    else if (timeStr.includes('pm')) timeStr = timeStr.replace('pm', 'AM');
    return timeStr;
}

function formatTimeExact(timestamp) {
    if (!timestamp) return "-";
    var date = new Date(timestamp);
    var utc = date.getTime() + (date.getTimezoneOffset() * 60000);
    var bhDate = new Date(utc + (3600000 * 3)); 
    var timeStr = bhDate.toLocaleString('en-US', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
    
    if (timeStr.includes('AM')) timeStr = timeStr.replace('AM', 'PM');
    else if (timeStr.includes('PM')) timeStr = timeStr.replace('PM', 'AM');
    else if (timeStr.includes('am')) timeStr = timeStr.replace('am', 'PM');
    else if (timeStr.includes('pm')) timeStr = timeStr.replace('pm', 'AM');
    return timeStr;
}

function getDateString(timestamp) {
    if(!timestamp) return "";
    var d = new Date(timestamp);
    var bhUtc = d.getTime() + (d.getTimezoneOffset() * 60000) + (3600000 * 3);
    var bhDate = new Date(bhUtc);
    var month = '' + (bhDate.getMonth() + 1), day = '' + bhDate.getDate(), year = bhDate.getFullYear();
    if (month.length < 2) month = '0' + month;
    if (day.length < 2) day = '0' + day;
    return [year, month, day].join('-');
}

function logAdminAction(actionTitle, detailsText) {
    if (!currentAdminPhone) return;
    db.ref('admin_logs').push({
        adminPhone: currentAdminPhone,
        adminName: currentAdminName || 'غير معروف',
        action: actionTitle,
        details: detailsText,
        timestamp: Date.now()
    });
}

// 2. نظام تسجيل الدخول
window.showReg = function() { document.getElementById('login-form').style.display='none'; document.getElementById('reg-form').style.display='block'; };
window.showLogin = function() { document.getElementById('login-form').style.display='block'; document.getElementById('reg-form').style.display='none'; };

window.registerAdmin = function() {
    var nm = document.getElementById('reg-name').value.trim();
    var ph = document.getElementById('reg-phone').value.trim();
    var ps = document.getElementById('reg-pass').value.trim();
    if(!nm || !ph || !ps) return alert("أكمل جميع الخانات");

    db.ref('admins/' + ph).once('value', snap => {
        if(snap.exists()) return alert("هذا الرقم مسجل مسبقاً!");
        db.ref('admins/' + ph).set({
            name: nm, phone: ph, pass: ps, status: 'pending', failedPinAttempts: 0, createdAt: Date.now()
        }).then(() => { alert("تم إرسال طلبك! لن يتم تفعيل الحساب إلا بعد قبول السيرفر المركزي."); showLogin(); });
    });
};

window.adminLogin = function() {
    var ph = document.getElementById('admin-phone').value.trim();
    var ps = document.getElementById('admin-pass').value.trim();
    if(!ph || !ps) return alert("أدخل البيانات");

    db.ref('admins/' + ph).once('value', snap => {
        if(!snap.exists()) return alert("حساب غير موجود!");
        var adminData = snap.val();
        if(adminData.pass !== ps) return alert("كلمة المرور خاطئة!");
        if(adminData.status !== 'active') return alert("حسابك غير مفعل أو تم إيقافه من السيرفر! لا يمكنك الدخول.");
        
        currentAdminPhone = ph; 
        currentAdminName = adminData.name || ph; 
        db.ref('admins/' + ph).update({ failedPinAttempts: 0 }); 

        document.getElementById('auth-screen').style.display = 'none';
        document.getElementById('main-app').style.display = 'block';
        
        logAdminAction("تسجيل دخول", `قام الإداري ${currentAdminName} بتسجيل الدخول للنظام.`);
        startAdminListeners();
        
        var today = getDateString(Date.now()).split('-');
        document.getElementById('fin-date-picker').value = today[0] + '/' + today[1] + '/' + today[2];
    });
};

window.logout = function() { 
    if(confirm("هل تريد تسجيل الخروج؟")) {
        logAdminAction("تسجيل خروج", `قام الإداري ${currentAdminName} بتسجيل الخروج من النظام.`);
        setTimeout(() => location.reload(), 500);
    } 
};

// نظام الحماية
function verifySecurityPin(featureKey, validPins, customPromptMsg, callback) {
    if (!currentAdminPhone) return alert("حدث خطأ في جلسة الإدارة، الرجاء تسجيل الخروج والدخول مجدداً.");
    if (sessionUnlocks[featureKey] === true) { callback(); return; }

    var pin = prompt(customPromptMsg);
    if (pin === null) return; 

    if (validPins.includes(pin)) {
        sessionUnlocks[featureKey] = true; 
        db.ref('admins/' + currentAdminPhone).update({ failedPinAttempts: 0 });
        callback(); 
    } else {
        db.ref('admins/' + currentAdminPhone).once('value', snap => {
            var adminData = snap.val();
            var attempts = (adminData.failedPinAttempts || 0) + 1;

            if (attempts >= 5) {
                db.ref('admins/' + currentAdminPhone).update({ status: 'suspended', failedPinAttempts: 0 }).then(() => {
                    logAdminAction("محاولة اختراق أمنية", `تم طرد وإيقاف حساب الإداري ${currentAdminPhone} لمحاولته تجاوز الحماية بكلمة سر خاطئة 5 مرات.`);
                    alert("🚨 تم إيقاف حسابك الإداري وطرده من النظام بسبب إدخال الرقم السري بشكل خاطئ 5 مرات!\nيجب مراجعة الإدارة العليا.");
                    location.reload(); 
                });
            } else {
                db.ref('admins/' + currentAdminPhone).update({ failedPinAttempts: attempts }).then(() => {
                    alert(`الرقم السري خاطئ! ❌\nتبقى لك ${5 - attempts} محاولات قبل إيقاف حسابك نهائياً وطردك من النظام.`);
                });
            }
        });
    }
}

window.verifyLogsAccess = function() {
    verifySecurityPin('logs', ['34093532'], "🔒 حماية السجل: أدخل الرقم السري للوصول إلى سجل نشاطات الإدارة:", function() {
        switchPage('logs'); 
    });
};

// التنقل
window.toggleSidebar = function() {
    var sidebar = document.getElementById('adminSidebar');
    var overlay = document.getElementById('overlay');
    if(sidebar && overlay) {
        if (sidebar.classList.contains('active')) {
            sidebar.classList.remove('active');
            overlay.style.display = 'none';
        } else {
            sidebar.classList.add('active');
            overlay.style.display = 'block';
        }
    }
};

window.switchPage = function(pageId) {
    var sidebar = document.getElementById('adminSidebar');
    var overlay = document.getElementById('overlay');
    if(sidebar && overlay) {
        sidebar.classList.remove('active');
        overlay.style.display = 'none';
    }

    document.querySelectorAll('.page-section').forEach(p => p.style.display = 'none');
    var target = document.getElementById('page-' + pageId);
    if(target) target.style.display = 'block';
    
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    var navEl = document.getElementById('nav-' + pageId);
    if(navEl) navEl.classList.add('active'); 
    
    if(pageId === 'financials') {
        renderFinSummaries();
        if(currentFinMonTab) renderMonitoringTab(currentFinMonTab);
    }
    
    window.scrollTo(0,0);
};

window.toggleDetails = function(id) {
    var el = document.getElementById('det-' + id);
    if(el) { el.style.display = (el.style.display === 'none') ? 'block' : 'none'; }
};

window.openOrderModal = function(orderId) {
    var o = globalOrders.find(x => x.key === orderId);
    if(!o) return;

    var time = formatTimeFlip(o.timestamp);
    var pMethodHtml = getPaymentDetailsHtml(o);
    var delDetails = buildDeliveryDetailsForAdmin(o, false);
    var statText = o.status; 
    var statColor = "#888";
    var sLower = (o.status || '').toLowerCase();
    
    if(sLower.includes('finish') || sLower.includes('complet')) { statColor = "var(--success)"; statText = "مكتمل ✅"; }
    else if(sLower.includes('cancel') || sLower === 'ملغي') { statColor = "var(--admin-accent)"; statText = "ملغي ❌"; }
    else if(sLower.includes('accept') || sLower.includes('pick')) { statColor = "var(--admin-primary)"; statText = "قيد التنفيذ 🔄"; }
    else if(sLower.includes('wait')) { statColor = "#f39c12"; statText = "بانتظار مندوب ⏳"; }
    else if(sLower === 'pending_pricing') { statColor = "#8e44ad"; statText = "بانتظار التسعير 💲"; }

    var proofImageHtml = "";
    if (o.proofImage) {
        proofImageHtml = `
        <div style="background:#f0f7ff; padding:10px; border-radius:8px; margin-bottom:10px; border: 1px solid #005EB8; text-align:center;">
            <b style="color:#005EB8; font-size:13px; display:block; margin-bottom:5px;"><i class="fas fa-image"></i> إيصال الدفع (بنفت)</b>
            <a href="${o.proofImage}" target="_blank">
                <img src="${o.proofImage}" style="max-width:100%; max-height:150px; border-radius:6px; box-shadow:0 2px 5px rgba(0,0,0,0.1);">
            </a>
            <small style="display:block; margin-top:5px; color:#666;">اضغط للتكبير</small>
        </div>`;
    }

    var html = `
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #eee; padding-bottom:10px; margin-bottom:15px; padding-left: 20px;">
            <h3 style="margin:0; color:#333;">طلب #${o.key.slice(-5)}</h3>
            <span style="font-size:12px; font-weight:bold; color:white; background:${statColor}; padding:5px 10px; border-radius:6px;">${statText}</span>
        </div>
        <div style="font-size:13px; color:#666; margin-bottom:15px;"><i class="fas fa-clock"></i> ${time}</div>
        
        <div class="info-row"><span class="info-label">هاتف الزبون (المرسل):</span> <span dir="ltr">${o.user || '-'}</span></div>
        ${o.driver ? `<div class="info-row"><span class="info-label">المندوب:</span> <span dir="ltr">${o.driverName || '-'} (${o.driver})</span></div>` : ''}
        
        ${pMethodHtml}
        ${proofImageHtml}
        
        <div style="background:#fff5f5; padding:12px; border-radius:8px; margin-bottom:10px; border:1px solid #ffcccc;">
            <b style="font-size:13px; color:var(--admin-accent); display:block; margin-bottom:8px;"><i class="fas fa-store"></i> بيانات الاستلام (المحل/المرسل):</b>
            <div class="info-row"><span class="info-label">المنطقة:</span> <span>${o.pArea || '-'}</span></div>
            <div class="info-row"><span class="info-label">المجمع:</span> <span>${o.pBlock || '-'}</span></div>
            <div class="info-row"><span class="info-label">الطريق:</span> <span>${o.pRoad || '-'}</span></div>
            <div class="info-row"><span class="info-label">رقم المنزل:</span> <span>${o.pHouse || '-'}</span></div>
            <div class="info-row"><span class="info-label">الشقة/النوع:</span> <span>${o.pType || '-'}</span></div>
            <div class="info-row"><span class="info-label">هاتف الاستلام:</span> <span dir="ltr" style="font-weight:bold;">${o.pPhone || o.phone || '-'}</span></div>
            ${o.pickup || o.pLink ? `<div style="margin-top:8px; text-align:center;"><a href="${o.pickup || o.pLink}" target="_blank" style="color:#0fbcf9; font-size:13px; text-decoration:underline; font-weight:bold;"><i class="fas fa-link"></i> فتح خريطة/رابط الاستلام 📍</a></div>` : ''}
        </div>
        ${delDetails}
    `;
    
    document.getElementById('modal-content-body').innerHTML = html;
    document.getElementById('order-details-modal').style.display = 'flex';
};

window.closeOrderModal = function() {
    document.getElementById('order-details-modal').style.display = 'none';
};

// --- تعديل حساب التحصيل ---
function getPaymentDetailsHtml(o) {
    var cat = o.productCategory || o.pItemType || 'غير محدد';
    var pMethod = o.method || o.paymentMethod || 'غير محدد';

    var totalCollection = 0;
    var delivs = [];
    if (o.isBundle && o.deliveries) {
        delivs = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
        delivs.forEach(d => { totalCollection += parseFloat(d.dCollection || d.collectionAmount || 0); });

        if ((pMethod === 'غير محدد' || pMethod === 'wallet' || !o.method || pMethod === '') && delivs.length > 0) {
            if (delivs[0].method && delivs[0].method !== 'wallet') {
                pMethod = delivs[0].method;
            }
        }
    } else {
        totalCollection = parseFloat(o.collectionAmount || 0);
    }

    var wAmt = parseFloat(o.walletDiscount || o.walletAmount || 0);
    var oPrice = parseFloat(o.price || 0);
    var finalPrice = parseFloat(o.finalPriceCustomer !== undefined ? o.finalPriceCustomer : oPrice); 
    
    if(wAmt > 0) {
        if(finalPrice <= 0 || pMethod.toLowerCase() === 'wallet') {
            pMethod = 'مدفوع بالكامل (محفظة) 💰';
        } else if(pMethod.includes('كاش') || pMethod.toLowerCase() === 'cash') {
            pMethod = 'محفظة + كاش 💵';
        } else if(pMethod.includes('بنفت') || pMethod.toLowerCase() === 'benefit') {
            pMethod = 'محفظة + بنفت 💳';
        } else {
            pMethod = 'محفظة + ' + (pMethod === 'Benefit' ? 'بنفت 💳' : (pMethod === 'Cash' ? 'كاش 💵' : pMethod));
        }
    } else {
        if(pMethod.toLowerCase() === 'cash') pMethod = 'كاش 💵';
        else if(pMethod.toLowerCase() === 'benefit') pMethod = 'بنفت 💳';
    }

    var html = `<div style="background:#eef6ff; border:1px solid #cce5ff; padding:12px; border-radius:8px; margin-bottom:15px; margin-top:10px;">`;
    html += `<b style="color:#005EB8; display:block; margin-bottom:10px;"><i class="fas fa-info-circle"></i> تفاصيل المنتج والدفع</b>`;
    html += `<div class="info-row"><span class="info-label">صنف المنتج:</span> <span style="font-weight:bold;">${cat}</span></div>`;
    html += `<div class="info-row"><span class="info-label">طريقة الدفع:</span> <span class="badge badge-warning" style="color:#333; background:#f1c40f;">${pMethod}</span></div>`;
    html += `<div class="info-row"><span class="info-label">مبلغ التحصيل (للمتجر):</span> <span style="color:#e67e22; font-weight:bold;">${totalCollection.toFixed(3)} د.ب</span></div>`;

    html += `<hr style="border:0; border-top:1px dashed #b8daff; margin:10px 0;">`;
    
    if(wAmt > 0) {
        html += `<div class="info-row"><span class="info-label">أجرة التوصيل الأصلية:</span> <del style="color:#DA291C;">${oPrice.toFixed(3)} د.ب</del></div>`;
        html += `<div class="info-row"><span class="info-label">دفع من المحفظة:</span> <span style="color:#27ae60; font-weight:bold;">-${wAmt.toFixed(3)} د.ب</span></div>`;
        html += `<div class="info-row"><span class="info-label">المبلغ المتبقي للدفع:</span> <b style="color:#005EB8; font-size:14px;">${finalPrice.toFixed(3)} د.ب</b></div>`;
    } else {
        html += `<div class="info-row"><span class="info-label">أجرة التوصيل الإجمالية:</span> <b style="color:#005EB8; font-size:14px;">${oPrice.toFixed(3)} د.ب</b></div>`;
    }
    
    html += `</div>`;
    return html;
}

// --- وظيفة الأرشفة التلقائية ---
window.autoArchiveOldOrders = function() {
    console.log("🛠️ جاري فحص البيانات القديمة للأرشفة التلقائية...");
    var thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;
    var cutoffDate = Date.now() - thirtyDaysInMs;

    db.ref('orders').orderByChild('timestamp').endAt(cutoffDate).once('value', snap => {
        if (!snap.exists()) return;

        var archiveUpdates = {};
        var deleteUpdates = {};
        var count = 0;

        snap.forEach(child => {
            var orderId = child.key;
            var orderData = child.val();
            archiveUpdates['archived_orders/' + orderId] = orderData;
            deleteUpdates['orders/' + orderId] = null;
            count++;
        });

        db.ref().update(archiveUpdates).then(() => {
            return db.ref().update(deleteUpdates);
        }).then(() => {
            if(count > 0) logAdminAction("أرشفة تلقائية", `تم تنظيف السيرفر وأرشفة ${count} طلب مر عليها أكثر من شهر.`);
        });
    });
};

function startAdminListeners() {
    db.ref('orders').limitToLast(50).on('value', snap => {
        globalOrders = [];
        snap.forEach(c => { var o = c.val(); o.key = c.key; globalOrders.push(o); });
        globalOrders.reverse(); 
        renderOrdersPage(); 
        renderDriversPage(); 
        renderUsersPage();   
        renderCollectionsPage(); 
        renderRatingsPage(); 
        if(document.getElementById('page-financials').style.display === 'block') {
            renderFinSummaries();
            if(currentFinMonTab) renderMonitoringTab(currentFinMonTab);
        }
        
        var activeDriverTitle = document.getElementById('driver-details-title') ? document.getElementById('driver-details-title').innerText : "";
        if(activeDriverTitle && activeDriverTitle.includes("سجل طلبات")) {
            var activePhone = document.getElementById('list-driver-orders-details').getAttribute('data-active-phone');
            if(activePhone) viewDriverOrders(activePhone);
        }

        var activeCustomerTitle = document.getElementById('customer-details-title') ? document.getElementById('customer-details-title').innerText : "";
        if(activeCustomerTitle && activeCustomerTitle.includes("طلبات الزبون:")) {
            var activeCusPhone = document.getElementById('list-customer-orders-details').getAttribute('data-active-phone');
            var activeCusName = document.getElementById('list-customer-orders-details').getAttribute('data-active-name');
            if(activeCusPhone) viewCustomerOrders(activeCusPhone, activeCusName);
        }
    });

    db.ref('drivers').on('value', snap => {
        globalDrivers = [];
        snap.forEach(c => { var d = c.val(); d.key = c.key; globalDrivers.push(d); });
        renderDriversPage();
        renderRatingsPage(); 
        populateDriversForReports();
        if(document.getElementById('page-financials').style.display === 'block' && currentFinMonTab === 'drivers') {
            if(document.getElementById('search-mon-driver-input').value.trim() !== '') renderDriverLedger();
        }
    });

    db.ref('users').on('value', snap => {
        globalUsers = [];
        snap.forEach(c => { var u = c.val(); u.key = c.key; globalUsers.push(u); });
        renderUsersPage();
        populateCustomersForReports(); // تحديث قائمة الزبائن في قسم التقارير تلقائياً
        if(document.getElementById('page-financials').style.display === 'block' && currentFinMonTab === 'users') {
            if(document.getElementById('search-mon-user-input').value.trim() !== '') renderUserLedger();
        }
    });

    db.ref('admin_logs').on('value', snap => {
        globalLogs = [];
        snap.forEach(c => { var l = c.val(); l.key = c.key; globalLogs.push(l); });
        renderLogsPage();
        if(document.getElementById('page-financials').style.display === 'block') {
            if(currentFinMonTab === 'users' && document.getElementById('search-mon-user-input').value.trim() !== '') renderUserLedger();
            if(currentFinMonTab === 'drivers' && document.getElementById('search-mon-driver-input').value.trim() !== '') renderDriverLedger();
        }
    });

    db.ref('wallet_logs').on('value', snap => {
        globalWalletLogs = [];
        snap.forEach(c => { var w = c.val(); w.key = c.key; globalWalletLogs.push(w); });
        if(document.getElementById('page-financials').style.display === 'block') {
            if(currentFinMonTab === 'users' && document.getElementById('search-mon-user-input').value.trim() !== '') renderUserLedger();
            if(currentFinMonTab === 'drivers' && document.getElementById('search-mon-driver-input').value.trim() !== '') renderDriverLedger();
        }
    });

    db.ref('complaints').on('value', snap => {
        globalComplaints = [];
        snap.forEach(c => { var comp = c.val(); comp.key = c.key; globalComplaints.push(comp); });
        renderComplaintsPage(); 
        renderDriversPage(); 
    });

    setTimeout(window.autoArchiveOldOrders, 5000);
}

// المالية
var currentFinMainTab = 'summaries';
var currentFinSubTab = 'profit';
var currentFinMonTab = 'benefit';

window.switchFinMainTab = function(tab) {
    currentFinMainTab = tab;
    document.getElementById('fin-tab-summaries').classList.remove('active');
    document.getElementById('fin-tab-monitoring').classList.remove('active');
    document.getElementById('fin-tab-' + tab).classList.add('active');

    document.getElementById('fin-section-summaries').style.display = (tab === 'summaries') ? 'block' : 'none';
    document.getElementById('fin-section-monitoring').style.display = (tab === 'monitoring') ? 'block' : 'none';

    if(tab === 'summaries') renderFinSummaries();
    if(tab === 'monitoring') renderMonitoringTab(currentFinMonTab);
};

window.switchFinSubTab = function(tab) {
    currentFinSubTab = tab;
    document.getElementById('fin-sub-profit').classList.remove('active');
    document.getElementById('fin-sub-liabilities').classList.remove('active');
    document.getElementById('fin-sub-' + tab).classList.add('active');

    document.getElementById('fin-content-profit').style.display = (tab === 'profit') ? 'block' : 'none';
    document.getElementById('fin-content-liabilities').style.display = (tab === 'liabilities') ? 'block' : 'none';
};

window.switchMonTab = function(tab) {
    currentFinMonTab = tab;
    document.getElementById('fin-mon-benefit').classList.remove('active');
    document.getElementById('fin-mon-users').classList.remove('active');
    document.getElementById('fin-mon-drivers').classList.remove('active');
    document.getElementById('fin-mon-' + tab).classList.add('active');
    
    renderMonitoringTab(tab);
};

window.renderFinSummaries = function() {
    var rawDate = document.getElementById('fin-date-picker').value.trim();
    if(!rawDate) {
        document.getElementById('fin-content-profit').innerHTML = '<p style="text-align:center; padding:20px;">الرجاء كتابة التاريخ للبحث...</p>';
        document.getElementById('fin-content-liabilities').innerHTML = '';
        return;
    }

    var cleanDate = rawDate.replace(/\s+/g, '').replace(/\//g, '-'); 
    var parts = cleanDate.split('-');
    var selectedDate = "";
    
    if (parts.length === 3) {
        var year, month, day;
        if (parts[2].length === 4) { year = parts[2]; month = parts[1]; day = parts[0]; }
        else if (parts[0].length === 4) { year = parts[0]; month = parts[1]; day = parts[2]; }
        else { year = parts[2]; month = parts[1]; day = parts[0]; }
        if (month.length === 1) month = '0' + month;
        if (day.length === 1) day = '0' + day;
        selectedDate = `${year}-${month}-${day}`;
    } else {
        selectedDate = rawDate; 
    }

    var sumDeliveryRevenue = 0;
    var sumDriverProfit = 0;
    var sumAdminProfit = 0;
    var sumCash = 0;
    var sumBenefit = 0;

    var sumLiabilitiesPending = 0;
    var sumLiabilitiesSettled = 0;

    globalOrders.forEach(o => {
        var sLower = (o.status || '').toLowerCase();
        var orderDate = getDateString(o.finishedAt || o.timestamp);
        
        if((sLower.includes('finish') || sLower.includes('complet') || sLower === 'مكتمل') && orderDate === selectedDate) {
            
            var price = parseFloat(o.price || 0);
            var formulaProfit = 0;
            if (price > 0) {
                let p = price;
                let cr = (p <= 1.0) ? 0.10 : (p <= 1.8) ? 0.15 : (p <= 2.2) ? 0.20 : 0.25;
                formulaProfit = p - (p * cr);
            }
            var dProfit = o.customDriverProfit ? parseFloat(o.customDriverProfit) : formulaProfit;
            var aProfit = price - dProfit;

            sumDeliveryRevenue += price;
            sumDriverProfit += dProfit;
            sumAdminProfit += aProfit;

            var finalPrice = parseFloat(o.finalPriceCustomer !== undefined ? o.finalPriceCustomer : price);
            var pMethod = (o.method || '').toLowerCase();
            if(o.isBundle && o.deliveries && o.deliveries.length > 0 && (!pMethod || pMethod==='wallet')) {
                var delivs = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
                for (let d of delivs) {
                    if (d.method && d.method.toLowerCase() !== 'wallet') { pMethod = d.method.toLowerCase(); break; }
                }
            }

            if(pMethod.includes('cash') || pMethod === 'كاش') sumCash += finalPrice;
            else if(pMethod.includes('benefit') || pMethod === 'بنفت') sumBenefit += finalPrice;

            var totalProductValue = 0;
            if (o.isBundle && o.deliveries) {
                var arrDels = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
                arrDels.forEach(d => { totalProductValue += parseFloat(d.dCollection || d.collectionAmount || 0); });
            } else {
                totalProductValue += parseFloat(o.collectionAmount || 0);
            }

            if(totalProductValue > 0) {
                if(o.isCollectionSettled) sumLiabilitiesSettled += totalProductValue;
                else sumLiabilitiesPending += totalProductValue;
            }
        }
    });

    var profitHtml = `
        <div class="admin-card" style="border: 2px solid #005EB8;">
            <div class="card-header" style="background:#eef6ff;"><b style="color:#005EB8;"><i class="fas fa-chart-pie"></i> ملخص اليوم: ${selectedDate}</b></div>
            <div class="card-body">
                <div class="info-row"><span class="info-label">إجمالي رسوم التوصيل (شامل المحفظة):</span> <b style="color:#2c3e50; font-size:16px;">${sumDeliveryRevenue.toFixed(3)} د.ب</b></div>
                <div class="info-row"><span class="info-label">إجمالي أرباح المناديب:</span> <b style="color:#e67e22; font-size:16px;">${sumDriverProfit.toFixed(3)} د.ب</b></div>
                <div class="info-row" style="background:#f0fff4; padding:10px; border-radius:6px; border:1px dashed #27ae60; margin:10px 0;">
                    <span class="info-label" style="font-size:15px; color:#27ae60; font-weight:bold;">إجمالي أرباح الإدارة:</span> 
                    <b style="color:#27ae60; font-size:20px;">${sumAdminProfit.toFixed(3)} د.ب</b>
                </div>
                <div style="display:flex; gap:10px; margin-top:15px; border-top:1px dashed #ddd; padding-top:10px;">
                    <div style="flex:1; background:#fffbe6; padding:10px; border-radius:6px; text-align:center; border:1px solid #f1c40f;">
                        <span style="font-size:11px; color:#555;">المبالغ الكاش 💵</span><br>
                        <b style="color:#d35400;">${sumCash.toFixed(3)} د.ب</b>
                    </div>
                    <div style="flex:1; background:#f4f6f9; padding:10px; border-radius:6px; text-align:center; border:1px solid #3498db;">
                        <span style="font-size:11px; color:#555;">المبالغ البنفت 💳</span><br>
                        <b style="color:#2980b9;">${sumBenefit.toFixed(3)} د.ب</b>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.getElementById('fin-content-profit').innerHTML = profitHtml;

    var totalLiabilities = sumLiabilitiesPending + sumLiabilitiesSettled;
    var liabHtml = `
        <div class="admin-card" style="border: 2px solid #DA291C;">
            <div class="card-header" style="background:#fff5f5;"><b style="color:#DA291C;"><i class="fas fa-hand-holding-usd"></i> أمانات المتاجر ليوم: ${selectedDate}</b></div>
            <div class="card-body">
                <div class="info-row"><span class="info-label">جميع مبالغ التحصيل لهذا اليوم:</span> <b style="color:#333; font-size:16px;">${totalLiabilities.toFixed(3)} د.ب</b></div>
                <div class="info-row" style="background:#fffbe6; padding:10px; border-radius:6px; border:1px dashed #f39c12; margin:10px 0;">
                    <span class="info-label" style="color:#e67e22; font-weight:bold;">مبالغ لم يتم تسديدها:</span> 
                    <b style="color:#d35400; font-size:18px;">${sumLiabilitiesPending.toFixed(3)} د.ب</b>
                </div>
                <div class="info-row" style="background:#f0fff4; padding:10px; border-radius:6px; border:1px dashed #27ae60; margin:10px 0;">
                    <span class="info-label" style="color:#27ae60; font-weight:bold;">مبالغ تم تسديدها للمتاجر:</span> 
                    <b style="color:#27ae60; font-size:18px;">${sumLiabilitiesSettled.toFixed(3)} د.ب</b>
                </div>
            </div>
        </div>
    `;
    document.getElementById('fin-content-liabilities').innerHTML = liabHtml;
};

window.renderMonitoringTab = function(tabName) {
    var contentDiv = document.getElementById('fin-mon-content');
    
    if (tabName === 'benefit') {
        var html = `<input type="text" id="search-mon-benefit" class="search-bar" placeholder="🔍 بحث برقم الطلب أو الهاتف..." onkeyup="filterMonList('search-mon-benefit', 'list-mon-benefit')"><div id="list-mon-benefit">`;
        var count = 0;
        
        globalOrders.forEach(o => {
            var pMethod = (o.method || '').toLowerCase();
            if(o.isBundle && o.deliveries) {
                var bDels = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
                if(bDels.length > 0 && (!pMethod || pMethod==='wallet')) {
                    for (let d of bDels) {
                        if (d.method && d.method.toLowerCase() !== 'wallet') { pMethod = d.method.toLowerCase(); break; }
                    }
                }
            }

            if(pMethod.includes('benefit') || pMethod === 'بنفت') {
                count++;
                var finalPrice = parseFloat(o.finalPriceCustomer !== undefined ? o.finalPriceCustomer : o.price || 0);
                var searchStr = `${o.key} ${o.user} ${o.userPhone||''}`.toLowerCase();
                var wAmt = parseFloat(o.walletDiscount || o.walletAmount || 0);
                var time = formatTimeExact(o.timestamp);

                var imgHtml = "";
                if(o.proofImage) {
                    imgHtml = `<div style="text-align:center; margin-top:10px;"><a href="${o.proofImage}" target="_blank"><img src="${o.proofImage}" style="max-height:100px; border-radius:6px; border:1px solid #ccc;"></a><br><small style="color:#888;">اضغط للتكبير</small></div>`;
                } else {
                    imgHtml = `<div style="text-align:center; margin-top:10px; padding:10px; background:#fff2f2; border:1px dashed #DA291C; border-radius:6px;"><span style="color:#DA291C; font-size:12px; font-weight:bold;">لا توجد صورة، تم الإنشاء من الإدارة</span></div>`;
                }

                html += `
                <div class="admin-card fin-mon-card" data-search="${searchStr}">
                    <div class="card-header" style="background:#eef6ff; font-size:13px; display:flex; justify-content:space-between;">
                        <b style="color:#005EB8;">طلب #${o.key.slice(-5)}</b>
                        <span style="color:#555;">${time}</span>
                    </div>
                    <div class="card-body">
                        <div class="info-row"><span class="info-label">هاتف الزبون:</span> <span dir="ltr">${o.user}</span></div>
                        <div class="info-row"><span class="info-label">المبلغ المدفوع من المحفظة:</span> <span style="color:#27ae60; font-weight:bold;">${wAmt.toFixed(3)} د.ب</span></div>
                        <div class="info-row"><span class="info-label">المبلغ المتبقي المطلوب كبنفت:</span> <b style="color:#e67e22; font-size:16px;">${finalPrice.toFixed(3)} د.ب</b></div>
                        ${imgHtml}
                    </div>
                </div>`;
            }
        });
        html += `</div>`;
        contentDiv.innerHTML = count ? html : '<p style="text-align:center; padding:20px; color:#888;">لا توجد فواتير بنفت</p>';
    } 
    else if (tabName === 'users') {
        var html = `
            <div style="background:#fff; padding:25px; border-radius:12px; box-shadow:0 4px 15px rgba(0,0,0,0.05); margin-bottom:20px; text-align:center; border:2px solid #8e44ad;">
                <label style="display:block; margin-bottom:15px; font-weight:bold; color:#8e44ad; font-size:16px;">🔍 أدخل رقم هاتف الزبون لاستعراض كشف حسابه:</label>
                <input type="text" id="search-mon-user-input" placeholder="رقم الهاتف..." style="width:100%; max-width:350px; padding:15px; font-size:22px; text-align:center; border:2px solid #ccc; border-radius:8px; font-weight:bold; letter-spacing:2px; margin-bottom:15px;" dir="ltr">
                <br>
                <button onclick="renderUserLedger()" class="btn-primary" style="background:#8e44ad; padding:15px 40px; font-size:18px; border-radius:8px; width:100%; max-width:350px;"><i class="fas fa-search"></i> عرض السجل المالي</button>
            </div>
            <div id="mon-user-ledger-content">
                <p style="text-align:center; padding:20px; color:#888;"><i class="fas fa-arrow-up"></i> الرجاء إدخال رقم الزبون للبحث واستعراض الكشف</p>
            </div>
        `;
        contentDiv.innerHTML = html;
    }
    else if (tabName === 'drivers') {
        var html = `
            <div style="background:#fff; padding:25px; border-radius:12px; box-shadow:0 4px 15px rgba(0,0,0,0.05); margin-bottom:20px; text-align:center; border:2px solid #34495e;">
                <label style="display:block; margin-bottom:15px; font-weight:bold; color:#34495e; font-size:16px;">🔍 أدخل رقم هاتف المندوب لاستعراض كشف حسابه:</label>
                <input type="text" id="search-mon-driver-input" placeholder="رقم الهاتف..." style="width:100%; max-width:350px; padding:15px; font-size:22px; text-align:center; border:2px solid #ccc; border-radius:8px; font-weight:bold; letter-spacing:2px; margin-bottom:15px;" dir="ltr">
                <br>
                <button onclick="renderDriverLedger()" class="btn-primary" style="background:#34495e; padding:15px 40px; font-size:18px; border-radius:8px; width:100%; max-width:350px;"><i class="fas fa-search"></i> عرض السجل المالي</button>
            </div>
            <div id="mon-driver-ledger-content">
                <p style="text-align:center; padding:20px; color:#888;"><i class="fas fa-arrow-up"></i> الرجاء إدخال رقم المندوب للبحث واستعراض الكشف</p>
            </div>
        `;
        contentDiv.innerHTML = html;
    }
};

window.filterMonList = function(inputId, listId) {
    var input = document.getElementById(inputId).value.toLowerCase();
    var list = document.getElementById(listId);
    if(!list) return;
    var cards = list.getElementsByClassName('fin-mon-card');
    for (var i = 0; i < cards.length; i++) {
        var searchableText = (cards[i].getAttribute('data-search') || "") + " " + cards[i].innerText.toLowerCase();
        cards[i].style.display = searchableText.includes(input) ? "" : "none";
    }
};

window.renderUserLedger = function() {
    var phone = document.getElementById('search-mon-user-input').value.trim();
    if(!phone) return alert("أدخل رقم الهاتف");
    
    var user = globalUsers.find(u => u.key === phone);
    if(!user) return document.getElementById('mon-user-ledger-content').innerHTML = '<p style="text-align:center; color:#DA291C; font-weight:bold; font-size:16px;">الزبون غير موجود في النظام ❌</p>';

    var events = [];
    
    globalOrders.forEach(o => {
        if(o.user === phone && (o.status==='finished'||o.status==='completed'||o.status==='مكتمل')) {
            var wAmt = parseFloat(o.walletDiscount || o.walletAmount || 0);
            if(wAmt > 0) {
                events.push({ time: o.timestamp, type: `انخصم مبلغ لطلب رقم #${o.key.slice(-5)}`, amount: wAmt, isAdd: false, isApp: false });
            }
        }
    });

    globalLogs.forEach(l => {
        if(l.action==='إضافة رصيد لزبون' && l.details.includes(phone)) {
            var match = l.details.match(/إضافة مبلغ ([\d\.]+) د\.ب/);
            if(match) {
                var amt = parseFloat(match[1]);
                var isDuplicate = globalWalletLogs.some(wl => Math.abs(wl.timestamp - l.timestamp) < 5000 && wl.phone === phone);
                if (!isDuplicate) {
                    var adminDisp = l.adminName || l.adminPhone || 'غير معروف';
                    events.push({ time: l.timestamp, type: `انضاف من الإدارة (الإداري: ${adminDisp})`, amount: amt, isAdd: true, isApp: false });
                }
            }
        }
    });

    globalWalletLogs.forEach(wl => {
        if (wl.phone === phone && wl.type === 'user') {
            events.push({
                time: wl.timestamp,
                type: wl.reason || 'إجراء في المحفظة (من السستم/التطبيق)',
                amount: parseFloat(wl.amount),
                isAdd: wl.isAdd,
                isApp: true 
            });
        }
    });

    var calculated = 0;
    events.forEach(e => { calculated += e.isAdd ? e.amount : -e.amount; });
    var actual = parseFloat(user.wallet||0);
    var diff = actual - calculated;
    
    if(Math.abs(diff) > 0.005) {
        var fbTypeStr = diff > 0 ? 'إيداع قديم مجهول / أو من تطبيق لم يُحدّث بعد' : 'خصم قديم مجهول / أو من تطبيق لم يُحدّث بعد';
        events.push({ time: Date.now(), type: fbTypeStr, amount: Math.abs(diff), isAdd: diff > 0, isFb: true });
    }

    events.sort((a,b) => b.time - a.time);

    var html = `<div style="background:#eef6ff; padding:20px; border-radius:8px; margin-bottom:15px; text-align:center; border:2px solid #8e44ad;">
                    <span style="color:#555; font-size:14px; font-weight:bold;">الرصيد الفعلي في محفظة الزبون:</span><br>
                    <b style="font-size:30px; color:#27ae60;">${actual.toFixed(3)} د.ب</b>
                </div>`;
                
    if(events.length === 0) html += `<p style="text-align:center; color:#888;">لا توجد حركات مالية مسجلة</p>`;
    
    events.forEach(e => {
        var cls = e.isFb ? 'fb' : (e.isAdd ? 'add' : 'sub');
        var sign = e.isAdd ? '+' : '-';
        var color = e.isAdd ? '#27ae60' : '#DA291C';
        
        var iconHtml = '';
        if (e.isFb) {
            iconHtml = '<i class="fas fa-database" style="font-size:20px; color:#f39c12; margin-left:10px;"></i>';
            color = '#d35400';
        } else if (e.isApp) {
            iconHtml = '<i class="fas fa-mobile-alt" style="font-size:18px; color:#8e44ad; margin-left:10px;"></i>';
        }
        
        html += `
        <div class="ledger-row ${cls}" style="${e.isFb ? 'padding:18px;' : ''}">
            <div style="display:flex; align-items:center;">
                ${iconHtml}
                <div>
                    <b style="font-size:${e.isFb ? '15px' : '13px'}; color:${e.isFb ? '#d35400' : (e.isApp ? '#8e44ad' : '#333')}; display:block; margin-bottom:4px;">${e.type}</b>
                    <span style="font-size:11px; color:#888;"><i class="fas fa-clock"></i> ${formatTimeExact(e.time)}</span>
                </div>
            </div>
            <div style="font-weight:bold; font-size:${e.isFb ? '18px' : '15px'}; color:${color};" dir="ltr">
                ${sign}${e.amount.toFixed(3)}
            </div>
        </div>`;
    });

    document.getElementById('mon-user-ledger-content').innerHTML = html;
};

window.renderDriverLedger = function() {
    var phone = document.getElementById('search-mon-driver-input').value.trim();
    if(!phone) return alert("أدخل رقم الهاتف");
    
    var driver = globalDrivers.find(d => d.phone === phone);
    if(!driver) return document.getElementById('mon-driver-ledger-content').innerHTML = '<p style="text-align:center; color:#DA291C; font-weight:bold; font-size:16px;">المندوب غير موجود في النظام ❌</p>';

    var events = [];
    
    globalOrders.forEach(o => {
        if(o.driver === phone && (o.status==='finished'||o.status==='completed'||o.status==='مكتمل')) {
            var price = parseFloat(o.price || 0);
            var formulaProfit = 0;
            if (price > 0) {
                let p = price; let cr = (p <= 1.0) ? 0.10 : (p <= 1.8) ? 0.15 : (p <= 2.2) ? 0.20 : 0.25;
                formulaProfit = p - (p * cr);
            }
            var pAmt = o.customDriverProfit ? parseFloat(o.customDriverProfit) : formulaProfit;
            if(pAmt > 0) {
                events.push({ time: o.finishedAt || o.timestamp, type: `انضاف ربح توصيل لطلب #${o.key.slice(-5)}`, amount: pAmt, isAdd: true, isApp: false });
            }

            var finalPrice = parseFloat(o.finalPriceCustomer !== undefined ? o.finalPriceCustomer : o.price || 0);
            var pMethod = (o.method || '').toLowerCase();
            if(o.isBundle && o.deliveries) {
                var dArr = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
                if(dArr.length > 0 && (!pMethod || pMethod==='wallet')) {
                    for (let d of dArr) {
                        if (d.method && d.method.toLowerCase() !== 'wallet') { pMethod = d.method.toLowerCase(); break; }
                    }
                }
            }
            
            if ((pMethod.includes('cash') || pMethod === 'كاش') && finalPrice > 0) {
                events.push({ time: o.finishedAt || o.timestamp, type: `انخصم لطلب (استلم كاش من الزبون) #${o.key.slice(-5)}`, amount: finalPrice, isAdd: false, isApp: false });
            }
        }
    });

    globalLogs.forEach(l => {
        if(l.action==='تصفير محفظة' && l.details.includes(phone)) {
            var match = l.details.match(/من مبلغ ([\-\d\.]+) د\.ب/);
            if(match) {
                var resetAmt = parseFloat(match[1]);
                var isDuplicate = globalWalletLogs.some(wl => Math.abs(wl.timestamp - l.timestamp) < 5000 && wl.phone === phone);
                if (!isDuplicate) {
                    var adminDisp = l.adminName || l.adminPhone || 'غير معروف';
                    events.push({ time: l.timestamp, type: `تم التصفير من الإدارة (الإداري: ${adminDisp})`, amount: Math.abs(resetAmt), isAdd: resetAmt < 0, isApp: false });
                }
            }
        }
    });

    globalWalletLogs.forEach(wl => {
        if (wl.phone === phone && wl.type === 'driver') {
            events.push({
                time: wl.timestamp,
                type: wl.reason || 'إجراء في المحفظة (من السستم/الإدارة)',
                amount: parseFloat(wl.amount),
                isAdd: wl.isAdd,
                isApp: true 
            });
        }
    });

    var calculated = 0;
    events.forEach(e => { calculated += e.isAdd ? e.amount : -e.amount; });
    var actual = parseFloat(driver.wallet||0);
    var diff = actual - calculated;
    
    if(Math.abs(diff) > 0.005) {
        var fbTypeStr = diff > 0 ? 'إيداع قديم مجهول / أو من تطبيق لم يُحدّث بعد' : 'خصم قديم مجهول / أو من تطبيق لم يُحدّث بعد';
        events.push({ time: Date.now(), type: fbTypeStr, amount: Math.abs(diff), isAdd: diff > 0, isFb: true });
    }

    events.sort((a,b) => b.time - a.time);

    var actualColor = actual < 0 ? '#DA291C' : '#27ae60';
    var actualText = actual < 0 ? 'مطلوب للإدارة' : 'يطلبه من الإدارة';

    var html = `<div style="background:#f4f6f9; padding:20px; border-radius:8px; margin-bottom:15px; text-align:center; border:2px solid #34495e;">
                    <span style="color:#555; font-size:14px; font-weight:bold;">رصيد المديونية الفعلي الحالي (${actualText}):</span><br>
                    <b style="font-size:30px; color:${actualColor};" dir="ltr">${actual.toFixed(3)} د.ب</b>
                </div>`;
                
    if(events.length === 0) html += `<p style="text-align:center; color:#888;">لا توجد حركات مالية مسجلة</p>`;
    
    events.forEach(e => {
        var cls = e.isFb ? 'fb' : (e.isAdd ? 'add' : 'sub');
        var sign = e.isAdd ? '+' : '-';
        var color = e.isAdd ? '#27ae60' : '#DA291C';
        var iconHtml = '';
        
        if (e.isFb) {
            iconHtml = '<i class="fas fa-database" style="font-size:20px; color:#f39c12; margin-left:10px;"></i>';
            color = '#d35400';
        } else if (e.isApp) {
            iconHtml = '<i class="fas fa-desktop" style="font-size:18px; color:#3498db; margin-left:10px;"></i>';
        }
        
        html += `
        <div class="ledger-row ${cls}" style="${e.isFb ? 'padding:18px;' : ''}">
            <div style="display:flex; align-items:center;">
                ${iconHtml}
                <div>
                    <b style="font-size:${e.isFb ? '15px' : '13px'}; color:${e.isFb ? '#d35400' : (e.isApp ? '#2980b9' : '#333')}; display:block; margin-bottom:4px;">${e.type}</b>
                    <span style="font-size:11px; color:#888;"><i class="fas fa-clock"></i> ${formatTimeExact(e.time)}</span>
                </div>
            </div>
            <div style="font-weight:bold; font-size:${e.isFb ? '18px' : '15px'}; color:${color};" dir="ltr">
                ${sign}${e.amount.toFixed(3)}
            </div>
        </div>`;
    });

    document.getElementById('mon-driver-ledger-content').innerHTML = html;
};

function renderCollectionsPage() {
    var pCount = 0, sCount = 0;
    var pendingHtml = '', settledHtml = '';

    globalOrders.forEach(o => {
        var sLower = (o.status || '').toLowerCase();
        if(sLower.includes('finish') || sLower.includes('complet')) {
            
            var totalProductValue = 0;
            if (o.isBundle && o.deliveries) {
                var cDels = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
                cDels.forEach(d => { totalProductValue += parseFloat(d.dCollection || d.collectionAmount || 0); });
            } else {
                totalProductValue += parseFloat(o.collectionAmount || 0);
            }

            if(totalProductValue > 0) {
                var time = formatTimeFlip(o.finishedAt || o.timestamp);
                var searchStr = `${o.user} ${o.key} ${o.driverName} ${o.driver}`.toLowerCase();

                var driverObj = globalDrivers.find(d => d.phone === o.driver) || {};
                var driverWallet = parseFloat(driverObj.wallet || 0);

                var price = parseFloat(o.price || 0);
                var formulaProfit = 0;
                if (price > 0) {
                    let p = price; let cr = (p <= 1.0) ? 0.10 : (p <= 1.8) ? 0.15 : (p <= 2.2) ? 0.20 : 0.25;
                    formulaProfit = p - (p * cr);
                }
                var orderProfit = o.customDriverProfit ? parseFloat(o.customDriverProfit) : formulaProfit;

                var amountToDemand = totalProductValue - (driverWallet + orderProfit);

                var demandColor = amountToDemand > 0 ? '#DA291C' : '#27ae60';
                var demandText = amountToDemand > 0 ? `نطالب المندوب بـ: ${amountToDemand.toFixed(3)} د.ب` : `المندوب يطلب الإدارة بـ: ${Math.abs(amountToDemand).toFixed(3)} د.ب`;

                var isSettled = o.isCollectionSettled === true;
                var headerBg = isSettled ? '#d4edda' : '#fff3cd';
                var headerBorder = isSettled ? '#27ae60' : '#f39c12';
                var headerColor = isSettled ? '#155724' : '#856404';

                var actionBtn = isSettled 
                    ? `<button disabled style="width:100%; background:#ecf0f1; color:#95a5a6; padding:12px; border:none; border-radius:8px; font-weight:bold; cursor:not-allowed;"><i class="fas fa-check-double"></i> تم التحويل وتصفية الحساب للمتجر</button>`
                    : `<button onclick="settleCollectionStore('${o.key}', '${o.user}', ${totalProductValue})" style="width:100%; background:#27ae60; color:white; padding:12px; border:none; border-radius:8px; font-weight:bold; cursor:pointer; box-shadow:0 2px 5px rgba(39, 174, 96, 0.3);"><i class="fas fa-check-circle"></i> تأكيد تحويل المبلغ للمتجر (إغلاق الأمانة)</button>`;

                var cardHtml = `
                <div class="admin-card" data-search="${searchStr}" style="margin-bottom: 15px; overflow: hidden; border: 1px solid ${headerBorder};">
                    <div class="card-header" style="background:${headerBg}; border-bottom:2px solid ${headerBorder}; text-align:center; padding: 15px;">
                        <span style="color:${headerColor}; font-size:16px; font-weight:bold;">
                            <i class="fas fa-store" style="margin-left: 5px;"></i> أمانات متجر / زبون: <span dir="ltr">${o.user}</span>
                        </span>
                    </div>
                    <div class="card-body" style="padding: 15px;">
                        <div class="info-row"><span class="info-label">رقم الطلب المكتمل:</span> <span style="font-weight:bold; color:#333;">${o.key}</span></div>
                        <div class="info-row"><span class="info-label">وقت الانتهاء:</span> <span>${time}</span></div>
                        <div class="info-row"><span class="info-label">طريقة الدفع:</span> <span>${o.method === 'Benefit' ? 'بنفت 💳' : 'كاش 💵'}</span></div>
                        <div class="info-row"><span class="info-label">المندوب المنفذ:</span> <span dir="ltr">${o.driverName || 'غير معروف'} (${o.driver || '-'})</span></div>
                        
                        <div style="background:#f9f9f9; padding:12px; border-radius:8px; margin:15px 0; border:1px solid #ddd;">
                            <b style="color:#333; font-size:13px; display:block; margin-bottom:10px; border-bottom:1px dashed #ccc; padding-bottom:5px;"><i class="fas fa-calculator"></i> تفاصيل الحساب المالي مع المندوب:</b>
                            <div style="display:flex; justify-content:space-between; margin-bottom:5px; font-size:13px;"><span>سعر التحصيل للمنتج:</span> <b style="color:#2980b9;">${totalProductValue.toFixed(3)} د.ب</b></div>
                            <div style="display:flex; justify-content:space-between; margin-bottom:5px; font-size:13px;"><span>رصيد المندوب الحالي في التطبيق:</span> <b>${driverWallet.toFixed(3)} د.ب</b></div>
                            <div style="display:flex; justify-content:space-between; margin-bottom:10px; font-size:13px;"><span>ربح المندوب من هذه التوصيلة:</span> <b style="color:#27ae60;">${orderProfit.toFixed(3)} د.ب</b></div>
                            
                            <div style="background:#fff; padding:10px; border-radius:6px; text-align:center; border:2px solid ${demandColor};">
                                <span style="font-size:12px; color:#555;">النتيجة (التحصيل - الرصيد - الربح)</span><br>
                                <b style="font-size:16px; color:${demandColor};">${demandText}</b>
                            </div>
                        </div>

                        <div style="background:#f4f6f9; padding:10px; border-radius:8px; text-align:center; margin:10px 0; border:2px dashed #2980b9;">
                            <span style="font-size:12px; color:#555;">المبلغ المطلوب إرساله لمتجر الزبون</span><br>
                            <b style="font-size:20px; color:#2980b9;">${totalProductValue.toFixed(3)} د.ب</b>
                        </div>

                        ${actionBtn}
                    </div>
                </div>`;

                if (isSettled) {
                    sCount++;
                    settledHtml += cardHtml;
                } else {
                    pCount++;
                    pendingHtml += cardHtml;
                }
            }
        }
    });

    var containerPending = document.getElementById('list-collections-pending');
    var containerSettled = document.getElementById('list-collections-settled');
    
    if(containerPending) containerPending.innerHTML = pCount ? pendingHtml : '<p style="text-align:center; padding:20px; color:#888;">لا توجد مبالغ تحصيل معلقة (جميع الأمانات مسددة ✅)</p>';
    if(containerSettled) containerSettled.innerHTML = sCount ? settledHtml : '<p style="text-align:center; padding:20px; color:#888;">لم يتم تحويل أي مبالغ للمتاجر بعد</p>';
}

window.settleCollectionStore = function(orderId, userPhone, amount) {
    if(confirm(`هل أنت متأكد أنك قمت بتحويل مبلغ ${amount} د.ب لمتجر الزبون (${userPhone})؟\nسيتم نقل الطلب إلى قسم (تم تحويلهم).`)) {
        db.ref('orders/' + orderId).update({ isCollectionSettled: true }).then(() => {
            alert("تم اعتماد التحويل وتصفية حساب هذا الطلب بنجاح.");
            logAdminAction("تصفية حساب متجر", `تم تصفية وتحويل أمانات بقيمة ${amount} د.ب للزبون ${userPhone} للطلب #${orderId.slice(-5)}`);
        });
    }
}

function renderRatingsPage() {
    var html = '';
    var sortedDrivers = [...globalDrivers].sort((a, b) => (b.ratingAvg || 0) - (a.ratingAvg || 0));

    sortedDrivers.forEach(d => {
        if(d.status === 'active' || d.ratingCount > 0) {
            var rAvg = parseFloat(d.ratingAvg || 0).toFixed(1);
            var rCount = d.ratingCount || 0;
            var percent = rCount > 0 ? ((rAvg / 5) * 100).toFixed(0) + '%' : '0%';
            var searchStr = `${d.name} ${d.phone}`.toLowerCase();
            
            var starsHtml = '';
            for(let i=1; i<=5; i++) {
                if(i <= Math.round(rAvg)) starsHtml += '<i class="fas fa-star" style="color:#f1c40f;"></i>';
                else starsHtml += '<i class="far fa-star" style="color:#ccc;"></i>';
            }

            html += `
            <div class="admin-card" data-search="${searchStr}">
                <div class="card-body" style="cursor:pointer;" onclick="viewDriverRatings('${d.phone}')">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <div>
                            <b style="font-size:16px; color:#333;">${d.name}</b>
                            <div style="font-size:12px; color:#888; margin-top:5px;" dir="ltr">${d.phone}</div>
                        </div>
                        <div style="text-align:center;">
                            <div style="font-size:18px; margin-bottom:5px;">${starsHtml}</div>
                            <div style="margin-bottom:3px;">
                                <span style="font-weight:bold; color:#f39c12; font-size:18px;">${rAvg}</span>
                                <span style="font-size:13px; color:#27ae60; font-weight:bold; margin-right:5px; background:#e8f8f5; padding:3px 8px; border-radius:6px;">${percent}</span>
                            </div>
                            <span style="font-size:11px; color:#666;"> (إجمالي التقييمات: ${rCount})</span>
                        </div>
                    </div>
                    <div style="text-align:center; color:#aaa; margin-top:12px; font-size:11px; border-top:1px dashed #eee; padding-top:8px;">
                        <i class="fas fa-eye"></i> اضغط لعرض صفحة التقييمات التفصيلية للمندوب
                    </div>
                </div>
            </div>`;
        }
    });

    var listEl = document.getElementById('list-ratings');
    if(listEl) listEl.innerHTML = html || '<p style="text-align:center; color:#888;">لا توجد تقييمات حتى الآن</p>';
}

window.viewDriverRatings = function(phone) {
    var d = globalDrivers.find(x => x.phone === phone);
    if(!d) return;
    document.getElementById('driver-ratings-title').innerText = "تقييمات المندوب: " + d.name;

    var ratedOrders = globalOrders.filter(o => o.isRated === true && (String(o.driver) === String(phone) || String(o.driverPhone) === String(phone)));

    var html = '';
    if(ratedOrders.length === 0) {
         html = '<p style="text-align:center; padding: 20px; color: #888;">لا توجد تفاصيل تقييمات فردية في الطلبات الحالية</p>';
    } else {
         ratedOrders.sort((a,b) => b.timestamp - a.timestamp).forEach(o => {
              var val = o.ratingValue || 0;
              var speedVal = o.speedRating || o.speedRatingValue || 0;
              var oTime = formatTimeFlip(o.timestamp);

              var buildStars = function(starsNum) {
                  let s = '';
                  for(let i=1; i<=5; i++) {
                      if(i <= starsNum) s += '<i class="fas fa-star" style="color:#f1c40f; font-size:14px;"></i>';
                      else s += '<i class="far fa-star" style="color:#ccc; font-size:14px;"></i>';
                  }
                  return s;
              };

              html += `<div style="background:#fff; border:1px solid #e1e8ef; padding:15px; border-radius:8px; margin-bottom:10px; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
                  <div style="display:flex; justify-content:space-between; margin-bottom: 10px; border-bottom:1px dashed #eee; padding-bottom: 8px;">
                      <b style="font-size:14px; color:#333;">طلب #${o.key.slice(-5)}</b>
                      <span style="font-size:12px; color:#888;"><i class="fas fa-clock"></i> ${oTime}</span>
                  </div>
                  <div style="display:flex; justify-content:space-between; margin-bottom: 8px; font-size: 13px;">
                      <span>التقييم العام للمندوب:</span>
                      <span>${buildStars(val)} <b style="color:#f39c12;">(${val})</b></span>
                  </div>
                  <div style="display:flex; justify-content:space-between; margin-bottom: 8px; font-size: 13px;">
                      <span>سرعة التوصيل:</span>
                      <span>${buildStars(speedVal)} <b style="color:#f39c12;">(${speedVal})</b></span>
                  </div>
                  ${o.ratingComment ? `<div style="margin-top:10px; color:#555; background:#f9f9f9; padding:10px; border-radius: 6px; font-size: 13px; font-style: italic;">"${o.ratingComment}"</div>` : ''}
              </div>`;
         });
    }
    document.getElementById('list-driver-ratings-details').innerHTML = html;
    switchPage('driver-ratings-details');
}

function renderComplaintsPage() {
    var html = '';
    var count = 0;

    globalComplaints.sort((a, b) => b.timestamp - a.timestamp).forEach(c => {
        count++;
        var time = formatTimeFlip(c.timestamp);
        var searchStr = `${c.driverName} ${c.driverPhone} ${c.userPhone} ${c.orderId}`.toLowerCase();
        
        var isResolved = c.status === 'resolved';
        var statusBadge = isResolved 
            ? '<span class="badge badge-success">تم حلها ✅</span>' 
            : '<span class="badge badge-danger">شكوى جديدة 🚨</span>';

        var actionBtn = isResolved 
            ? `<button disabled style="width:100%; background:#ecf0f1; color:#95a5a6; padding:10px; border:none; border-radius:8px; cursor:not-allowed;">تم الإجراء وإغلاق الشكوى</button>`
            : `<button onclick="resolveComplaint('${c.key}')" style="width:100%; background:#2e86de; color:white; padding:10px; border:none; border-radius:8px; font-weight:bold; cursor:pointer;">إغلاق وحل الشكوى ✔️</button>`;

        html += `
        <div class="admin-card" data-search="${searchStr}" style="${isResolved ? 'opacity:0.7;' : 'border-right: 5px solid #DA291C;'}">
            <div class="card-header" style="display:flex; justify-content:space-between;">
                <b>بلاغ على المندوب: ${c.driverName}</b>
                ${statusBadge}
            </div>
            <div class="card-body">
                <div class="info-row"><span class="info-label">وقت البلاغ:</span> <span>${time}</span></div>
                <div class="info-row"><span class="info-label">رقم الطلب المرتبط:</span> <span>${c.orderId}</span></div>
                <div class="info-row"><span class="info-label">هاتف المندوب:</span> <span dir="ltr">${c.driverPhone}</span></div>
                <div class="info-row"><span class="info-label">هاتف الزبون المشتكي:</span> <span dir="ltr">${c.userPhone}</span></div>
                
                <div style="background:#fff5f5; padding:12px; border-radius:8px; margin:15px 0; border:1px solid #ffcccc;">
                    <b style="color:#DA291C; font-size:12px; display:block; margin-bottom:5px;">تفاصيل الشكوى من الزبون:</b>
                    <p style="margin:0; font-size:14px; color:#333; line-height:1.5;">"${c.complaintText}"</p>
                </div>
                
                ${actionBtn}
            </div>
        </div>`;
    });

    var listEl = document.getElementById('list-complaints');
    if(listEl) listEl.innerHTML = count ? html : '<p style="text-align:center; padding:20px; color:#888;">لا توجد شكاوى أو بلاغات حالياً</p>';
}

window.resolveComplaint = function(complaintKey) {
    if(confirm("هل تم اتخاذ الإجراء اللازم وتريد إغلاق هذه الشكوى؟")) {
        db.ref('complaints/' + complaintKey).update({ status: 'resolved' }).then(() => {
            alert("تم إغلاق الشكوى بنجاح.");
            logAdminAction("حل شكوى", `تم إغلاق وحل الشكوى المعرفة بـ ${complaintKey}`);
        });
    }
}


function renderLogsPage() {
    var html = '';
    globalLogs.sort((a, b) => b.timestamp - a.timestamp);
    
    globalLogs.forEach(log => {
        var time = formatTimeFlip(log.timestamp);
        var searchableStr = `${log.action} ${log.details} ${log.adminPhone} ${log.adminName || ''}`.toLowerCase();
        var adminDisplay = log.adminName ? `${log.adminName} (${log.adminPhone})` : log.adminPhone;
        
        html += `
        <div class="admin-card" data-search="${searchableStr}" style="margin-bottom:10px;">
            <div class="card-header" style="background:#f4f6f9; display:flex; justify-content:space-between; align-items:center;">
                <b style="color:var(--admin-primary); font-size:14px;"><i class="fas fa-info-circle"></i> ${log.action}</b>
                <span style="font-size:11px; color:#888;">${time}</span>
            </div>
            <div class="card-body">
                <p style="margin:5px 0 10px 0; font-size:13px; color:#333; line-height:1.5;">${log.details}</p>
                <div style="border-top:1px dashed #ddd; padding-top:8px;">
                    <span style="font-size:11px; color:#555;"><b>المنفذ (الإداري):</b> <span dir="ltr">${adminDisplay}</span></span>
                </div>
            </div>
        </div>`;
    });
    
    var listEl = document.getElementById('list-admin-logs');
    if(listEl) {
        listEl.innerHTML = html || '<p style="text-align:center;">لا توجد سجلات بعد</p>';
    }
}

function renderOrdersPage() {
    var wHtml='', aHtml='', pHtml='', hHtml='';
    var waitingCount=0, activeCount=0, pricingCount=0, historyCount=0;

    globalOrders.forEach(o => {
        var time = formatTimeFlip(o.timestamp);
        
        var deliveries = [];
        if (o.isBundle && o.deliveries) {
            deliveries = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
        } else {
            deliveries = [{dArea: o.dArea}];
        }
        
        var isBundle = o.isBundle ? `<span class="badge badge-warning">مجمع (${deliveries.length})</span>` : '';
        var priceDisplay = o.price ? parseFloat(o.price).toFixed(3) + ' د.ب' : 'غير مسعر';
        var pArea = o.pArea || 'غير محدد';
        
        var dAreas = deliveries.map(d => d.dArea || 'غير محدد').join(' ، ');

        var formulaProfit = 0;
        if (o.price) {
            let p = parseFloat(o.price);
            let cr = (p <= 1.0) ? 0.10 : (p <= 1.8) ? 0.15 : (p <= 2.2) ? 0.20 : 0.25;
            formulaProfit = p - (p * cr);
        }
        var currentProfit = o.customDriverProfit ? parseFloat(o.customDriverProfit) : formulaProfit;
        var profitDisplayHtml = o.price 
            ? (o.customDriverProfit ? `<div style="font-size:11px; color:#d35400; font-weight:bold; margin-top:3px;">ربح المندوب: ${currentProfit.toFixed(3)} د.ب (مُعدل)</div>` : `<div style="font-size:11px; color:#27ae60; font-weight:bold; margin-top:3px;">ربح المندوب: ${currentProfit.toFixed(3)} د.ب</div>`)
            : `<div style="font-size:11px; color:#999; margin-top:3px;">الربح يحدد بعد التسعير</div>`;

        var inlineProofImageHtml = "";
        if (o.proofImage) {
            inlineProofImageHtml = `
            <div style="background:#f0f7ff; padding:10px; border-radius:8px; margin-bottom:10px; border: 1px solid #005EB8; text-align:center;">
                <b style="color:#005EB8; font-size:13px; display:block; margin-bottom:5px;"><i class="fas fa-image"></i> إيصال الدفع المرفق (بنفت)</b>
                <a href="${o.proofImage}" target="_blank">
                    <img src="${o.proofImage}" style="max-width:100%; max-height:150px; border-radius:6px; box-shadow:0 2px 5px rgba(0,0,0,0.1);">
                </a>
            </div>`;
        }

        var sLower = (o.status || '').toLowerCase();
        var statText = o.status;
        var statColor = "#888";
        if(sLower === 'waiting') { statText = "جديد ⏳"; statColor = "#f39c12"; }
        else if(sLower === 'accepted') { statText = "تم القبول 🔄"; statColor = "var(--admin-primary)"; }
        else if(sLower === 'picked_up') { statText = "تم الاستلام 📦"; statColor = "var(--admin-primary)"; }
        else if(sLower === 'pending_pricing') { statText = "بانتظار التسعير 💲"; statColor = "#8e44ad"; }
        else if(sLower.includes('finish') || sLower.includes('complet')) { statText = "مكتمل ✅"; statColor = "var(--success)"; }
        else if(sLower.includes('cancel') || sLower === 'ملغي') { statText = "ملغي ❌"; statColor = "var(--admin-accent)"; }

        var summaryHtml = `
            <div class="card-header" style="background:#eef6ff; padding: 12px; border-bottom: 1px solid #dce9f5;">
                <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
                    <span style="color:#005EB8; font-weight:bold; font-size:16px;">طلب #${o.key.slice(-5)} ${isBundle}</span>
                    <span style="font-size:12px; font-weight:bold; color:white; background:${statColor}; padding:6px 12px; border-radius:6px;">${statText}</span>
                </div>
            </div>
            <div class="card-body" style="padding: 15px; flex-grow: 1;">
                <div style="font-size:13px; color:#666; margin-bottom:12px; font-weight:bold;"><i class="fas fa-clock"></i> ${time}</div>
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <div style="font-size:12px; color:#333; margin-bottom:4px;"><b>📍 من:</b> ${pArea}</div>
                        <div style="font-size:12px; color:#333;"><b>🎯 إلى:</b> ${dAreas}</div>
                    </div>
                    <div style="text-align:left;">
                        <span style="color:var(--admin-accent); font-weight:bold; font-size:14px;">${priceDisplay}</span>
                        ${profitDisplayHtml}
                    </div>
                </div>
                ${getPaymentDetailsHtml(o)}
                ${inlineProofImageHtml}
            </div>`;

        var detailsBtnHtml = `<button onclick="openOrderModal('${o.key}')" class="btn-primary" style="width:100%; padding:12px; font-size:14px; border-radius:8px; font-weight:bold; margin-bottom:10px;"><i class="fas fa-file-alt"></i> عرض تفاصيل الطلب بالكامل</button>`;

        var cancelBtnSq = `<button style="flex:1; min-width:65px; background:#DA291C; color:white; border:none; border-radius:10px; padding:12px 5px; cursor:pointer; font-weight:bold; font-size:11px; display:flex; flex-direction:column; align-items:center; gap:8px;" onclick="cancelOrder('${o.key}')"><i class="fas fa-times-circle" style="font-size:22px;"></i><span style="text-align:center;">إلغاء الطلب</span></button>`;
        var assignBtnSq = `<button style="flex:1; min-width:65px; background:#2e86de; color:white; border:none; border-radius:10px; padding:12px 5px; cursor:pointer; font-weight:bold; font-size:11px; display:flex; flex-direction:column; align-items:center; gap:8px;" onclick="toggleAssignDriver('${o.key}')"><i class="fas fa-user-check" style="font-size:22px;"></i><span style="text-align:center;">تعيين مندوب</span></button>`;
        var assignDivHtml = `<div id="assign-div-${o.key}" style="display:none; margin-top:10px; padding:10px; background:#eef6ff; border-radius:8px; border:1px solid #cce5ff;"><input type="text" id="assign-input-${o.key}" placeholder="أدخل رقم أو اسم المندوب..." style="width:100%; padding:10px; border:1px solid #b8daff; border-radius:6px; margin-bottom:10px;"><button style="width:100%; background:#27ae60; color:white; border:none; border-radius:6px; padding:10px; font-weight:bold; cursor:pointer;" onclick="confirmAssignDriver('${o.key}')">تأكيد التعيين ✅</button></div>`;
        
        var updateBtnSq = `<button style="flex:1; min-width:65px; background:#34495e; color:white; border:none; border-radius:10px; padding:12px 5px; cursor:pointer; font-weight:bold; font-size:11px; display:flex; flex-direction:column; align-items:center; gap:8px;" onclick="toggleUpdateStatus('${o.key}')"><i class="fas fa-sliders-h" style="font-size:22px;"></i><span style="text-align:center;">تعديل الحالة</span></button>`;
        var updateDivHtml = `<div id="status-div-${o.key}" style="display:none; margin-top:10px; padding:10px; background:#f8f9fa; border-radius:8px; border:1px solid #ddd;"><select id="status-select-${o.key}" style="width:100%; padding:10px; border:1px solid #ccc; border-radius:6px; margin-bottom:10px;"><option value="waiting" ${o.status==='waiting'?'selected':''}>جديد (بانتظار مندوب)</option><option value="accepted" ${o.status==='accepted'?'selected':''}>تم القبول</option><option value="picked_up" ${o.status==='picked_up'?'selected':''}>تم الاستلام</option><option value="finished" ${(o.status==='finished'||o.status==='completed')?'selected':''}>مكتمل (تم التسليم)</option></select><button style="width:100%; background:#2e86de; color:white; border:none; border-radius:6px; padding:10px; font-weight:bold; cursor:pointer;" onclick="confirmUpdateStatus('${o.key}')">حفظ الحالة الجديدة ✅</button></div>`;

        var editProfitBtnSq = `<button style="flex:1; min-width:65px; background:#f39c12; color:white; border:none; border-radius:10px; padding:12px 5px; cursor:pointer; font-weight:bold; font-size:11px; display:flex; flex-direction:column; align-items:center; gap:8px;" onclick="toggleEditProfit('${o.key}')"><i class="fas fa-coins" style="font-size:22px;"></i><span style="text-align:center;">ربح المندوب</span></button>`;
        var editProfitDivHtml = `<div id="edit-profit-div-${o.key}" style="display:none; margin-top:10px; padding:10px; background:#fff8e1; border-radius:8px; border:1px solid #ffe082;"><div style="font-size:12px; color:#555; margin-bottom:8px; text-align:center;">سعر التوصيل للزبون: <b>${priceDisplay}</b></div><input type="number" id="edit-profit-input-${o.key}" placeholder="أدخل صافي ربح المندوب هنا..." value="${o.customDriverProfit ? parseFloat(o.customDriverProfit).toFixed(3) : ''}" style="width:100%; padding:10px; border:1px solid #ffd54f; border-radius:6px; margin-bottom:10px; text-align:center; font-weight:bold;"><button style="width:100%; background:#f39c12; color:white; border:none; border-radius:6px; padding:10px; font-weight:bold; cursor:pointer;" onclick="confirmEditProfit('${o.key}')">حفظ ربح المندوب وتحديث الطلب ✅</button></div>`;

        if(sLower === 'waiting') {
            waitingCount++;
            wHtml += `<div class="admin-card" style="display:flex; flex-direction:column; min-height: 100%; border:1px solid #e1e8ef;">
                ${summaryHtml}
                <div style="padding: 15px; background: #f9fbfd; border-top: 1px solid #eee; display: flex; flex-direction: column; margin-top: auto;">
                    ${detailsBtnHtml}
                    <b style="color:#555; font-size:12px; margin-bottom:8px;">إجراءات الإدارة السريعة:</b>
                    <div style="display:flex; gap:10px; flex-wrap:wrap; width:100%;">${assignBtnSq}${editProfitBtnSq}${cancelBtnSq}</div>
                    ${assignDivHtml}${editProfitDivHtml}
                </div>
            </div>`;
        } 
        else if(sLower === 'accepted' || sLower === 'picked_up') {
            activeCount++;
            var statLbl = sLower === 'accepted' ? 'تم القبول (في الطريق للمحل)' : 'تم الاستلام (في الطريق للزبون)';
            var adminButtonsHtml = sLower === 'accepted' 
                ? `<div style="display:flex; gap:10px; flex-wrap:wrap; width:100%;">${assignBtnSq}${updateBtnSq}${editProfitBtnSq}${cancelBtnSq}</div>${assignDivHtml}${updateDivHtml}${editProfitDivHtml}` 
                : `<div style="display:flex; gap:10px; flex-wrap:wrap; width:100%;">${updateBtnSq}${editProfitBtnSq}${cancelBtnSq}</div>${updateDivHtml}${editProfitDivHtml}`;
            aHtml += `<div class="admin-card" style="display:flex; flex-direction:column; min-height: 100%; border:1px solid #e1e8ef;">
                ${summaryHtml}
                <div style="padding: 15px; background: #f9fbfd; border-top: 1px solid #eee; display: flex; flex-direction: column; margin-top: auto;">
                    ${detailsBtnHtml}
                    <b style="color:#555; font-size:12px; margin-bottom:8px;">إجراءات الإدارة السريعة:</b>
                    ${adminButtonsHtml}
                </div>
            </div>`;
        }
        else if(sLower === 'pending_pricing') {
            pricingCount++;
            pHtml += `<div class="admin-card" style="display:flex; flex-direction:column; min-height: 100%; border:1px solid #e1e8ef;">
                ${summaryHtml}
                <div style="padding: 15px; background: #f9fbfd; border-top: 1px solid #eee; display: flex; flex-direction: column; margin-top: auto;">
                    ${detailsBtnHtml}
                    <div style="background:#fffbe6; padding:10px; border-radius:8px; text-align:center;">
                        <span class="info-label" style="display:block; margin-bottom:5px;">قيمة المنتج: ${parseFloat(o.collectionAmount || 0).toFixed(3)} د.ب</span>
                        <input type="number" id="price-input-${o.key}" class="price-input" placeholder="أدخل رسوم التوصيل...">
                        <button class="btn-action btn-green" onclick="submitPricing('${o.key}')">حفظ وإرسال الدفع</button>
                    </div>
                </div>
            </div>`;
        }
        else if(sLower.includes('finish') || sLower.includes('complet') || sLower.includes('cancel') || sLower === 'ملغي') {
            historyCount++;
            var finishedTime = o.finishedAt || o.timestamp;
            var timePassed = Date.now() - finishedTime;
            var thirtyMins = 30 * 60 * 1000;
            var canEditHistory = true;

            if ((sLower.includes('finish') || sLower.includes('complet')) && timePassed > thirtyMins) { canEditHistory = false; }

            var adminActionsHistory = "";
            var isCancelledStatus = (sLower.includes('cancel') || sLower === 'ملغي');
            
            if (canEditHistory && !isCancelledStatus) {
                adminActionsHistory = `<div style="display:flex; gap:10px; width:100%;">${updateBtnSq}</div>${updateDivHtml}`;
            } else if (!canEditHistory && !isCancelledStatus) {
                adminActionsHistory = `<p style="text-align:center; font-size:12px; color:#999; margin-top:5px; font-weight:bold;"><i class="fas fa-lock"></i> انتهت مهلة التعديل (تجاوز 30 دقيقة)</p>`;
            } else {
                adminActionsHistory = `<div style="display:flex; gap:10px; width:100%;">${updateBtnSq}</div>${updateDivHtml}`; 
            }

            var adminReasonHtml = (isCancelledStatus && o.cancelReason) ? `<div style="background:#fff2f2; border:1px dashed #DA291C; color:#DA291C; padding:8px; text-align:center; border-radius:6px; margin:10px 15px; font-size:12px;"><b>الإدارة ألغته لسبب:</b> ${o.cancelReason}</div>` : '';

            hHtml += `<div class="admin-card" style="display:flex; flex-direction:column; min-height: 100%; border:1px solid #e1e8ef;">
                ${summaryHtml}
                ${adminReasonHtml}
                <div style="padding: 15px; background: #f9fbfd; border-top: 1px solid #eee; display: flex; flex-direction: column; margin-top: auto;">
                    ${detailsBtnHtml}
                    <b style="color:#555; font-size:12px; margin-bottom:8px;">إجراءات الإدارة:</b>
                    ${adminActionsHistory}
                </div>
            </div>`;
        }
    });

    document.getElementById('list-waiting').innerHTML = waitingCount ? wHtml : '<p style="text-align:center;">لا يوجد طلبات جديدة</p>';
    document.getElementById('list-active').innerHTML = activeCount ? aHtml : '<p style="text-align:center;">لا يوجد طلبات نشطة</p>';
    document.getElementById('list-pricing').innerHTML = pricingCount ? pHtml : '<p style="text-align:center;">لا يوجد طلبات تسعير</p>';
    document.getElementById('list-history').innerHTML = historyCount ? hHtml : '<p style="text-align:center;">السجل فارغ</p>';
    
    if(document.getElementById('search-history').value !== '') filterList('search-history', 'list-history');
}

window.toggleEditProfit = function(id) { 
    var el = document.getElementById('edit-profit-div-' + id); 
    if(el) el.style.display = el.style.display === 'none' ? 'block' : 'none'; 
};

window.confirmEditProfit = function(id) {
    var newProfit = document.getElementById('edit-profit-input-' + id).value.trim();
    if(!newProfit || parseFloat(newProfit) <= 0) return alert("الرجاء إدخال صافي ربح صحيح أكبر من الصفر.");
    
    if(confirm(`هل أنت متأكد من تعديل صافي ربح المندوب إلى ${parseFloat(newProfit).toFixed(3)} د.ب؟\n(ملاحظة: هذا لن يغير رسوم التوصيل على الزبون)`)) {
        db.ref('orders/' + id).once('value', snap => {
            var o = snap.val();
            var updates = {};
            updates['customDriverProfit'] = parseFloat(newProfit);
            
            if (o.isBundle && o.deliveries) {
                var cDels = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
                if(cDels.length > 0) {
                    var dividedProfit = (parseFloat(newProfit) / cDels.length).toFixed(3);
                    cDels.forEach((del, idx) => {
                        updates[`deliveries/${idx}/customDriverProfit`] = parseFloat(dividedProfit);
                    });
                }
            }
            
            db.ref('orders/' + id).update(updates).then(() => { 
                alert("تم تحديث ربح المندوب بنجاح!"); 
                logAdminAction("تعديل ربح", `تم تعديل ربح المندوب للطلب #${id.slice(-5)} إلى ${parseFloat(newProfit).toFixed(3)} د.ب`);
                toggleEditProfit(id); 
            });
        });
    }
};

window.cancelOrder = function(orderId) {
    if(confirm("تحذير: هل أنت متأكد من إلغاء هذا الطلب نهائياً من النظام؟")) {
        db.ref('orders/' + orderId).once('value', snap => {
            var o = snap.val();
            if(!o) return;
            
            var updates = { status: 'canceled', canceledBy: 'admin', cancelReason: 'ملغي من الإدارة', finishedAt: Date.now() };
            
            db.ref('orders/' + orderId).update(updates).then(() => { 
                if(o.user) {
                    db.ref('users/' + o.user + '/canceledCount').set(firebase.database.ServerValue.increment(1));
                    db.ref('users/' + o.user + '/totalOrdersCount').set(firebase.database.ServerValue.increment(1));
                }
                if(o.driver) {
                    db.ref('drivers/' + o.driver + '/canceledCount').set(firebase.database.ServerValue.increment(1));
                }
                
                alert("تم الإلغاء بنجاح وتحديث إحصائيات السيرفر."); 
                logAdminAction("إلغاء طلب", `تم إلغاء الطلب رقم #${orderId.slice(-5)} من النظام نهائياً.`);
            });
        });
    }
};

window.toggleAssignDriver = function(id) { var el = document.getElementById('assign-div-' + id); if(el) el.style.display = el.style.display === 'none' ? 'block' : 'none'; };

window.confirmAssignDriver = function(id) {
    var inputVal = document.getElementById('assign-input-' + id).value.trim();
    if(!inputVal) return alert("الرجاء إدخال البيانات.");
    var driver = globalDrivers.find(d => d.phone === inputVal || d.name === inputVal);
    if(!driver) return alert("المندوب غير موجود.");
    if(confirm(`تعيين ( ${driver.name} ) لهذا الطلب؟`)) {
        db.ref('orders/' + id).update({ driver: driver.phone, driverPhone: driver.phone, driverName: driver.name, status: 'accepted' }).then(() => { 
            alert("تم التعيين بنجاح!"); 
            logAdminAction("تعيين مندوب", `تم تعيين المندوب ${driver.name} (${driver.phone}) للطلب رقم #${id.slice(-5)}`);
            toggleAssignDriver(id); 
        });
    }
};

window.toggleUpdateStatus = function(id) { var el = document.getElementById('status-div-' + id); if(el) el.style.display = el.style.display === 'none' ? 'block' : 'none'; };

window.confirmUpdateStatus = function(id) {
    var selStatus = document.getElementById('status-select-' + id).value;
    if(confirm("هل أنت متأكد من تغيير حالة الطلب؟")) {
        db.ref('orders/' + id).once('value', snap => {
            var o = snap.val();
            if(!o) return;

            var updates = { status: selStatus };
            if(selStatus === 'finished' || selStatus === 'canceled' || selStatus === 'waiting') updates.finishedAt = Date.now();
            
            db.ref('orders/' + id).update(updates).then(() => { 
                if(selStatus === 'finished' && o.status !== 'finished') {
                    if(o.user) {
                        db.ref('users/' + o.user + '/completedCount').set(firebase.database.ServerValue.increment(1));
                        db.ref('users/' + o.user + '/totalOrdersCount').set(firebase.database.ServerValue.increment(1));
                    }
                    if(o.driver) {
                        db.ref('drivers/' + o.driver + '/completedCount').set(firebase.database.ServerValue.increment(1));
                    }
                } else if (selStatus === 'canceled' && o.status !== 'canceled') {
                    if(o.user) {
                        db.ref('users/' + o.user + '/canceledCount').set(firebase.database.ServerValue.increment(1));
                        db.ref('users/' + o.user + '/totalOrdersCount').set(firebase.database.ServerValue.increment(1));
                    }
                    if(o.driver) {
                        db.ref('drivers/' + o.driver + '/canceledCount').set(firebase.database.ServerValue.increment(1));
                    }
                }

                alert("تم التحديث بنجاح!"); 
                logAdminAction("تحديث حالة طلب", `تم تغيير حالة الطلب #${id.slice(-5)} إلى (${selStatus})`);
                toggleUpdateStatus(id); 
            });
        });
    }
};

window.submitManualAdminOrder = function() {
    var uPhoneRaw = document.getElementById('new-order-u-phone').value.trim();
    var uCountryCode = document.getElementById('new-order-u-cc').value;
    
    var pCategory = document.getElementById('new-order-p-category').value.trim();

    var pPhone = document.getElementById('new-order-p-phone').value.trim();
    var pArea = document.getElementById('new-order-p-area').value.trim();
    var pBlock = document.getElementById('new-order-p-block').value.trim();
    var pRoad = document.getElementById('new-order-p-road').value.trim();
    var pHouse = document.getElementById('new-order-p-house').value.trim();
    var pType = document.getElementById('new-order-p-type').value.trim();
    var pLink = document.getElementById('new-order-p-link').value.trim();

    var dCollection = document.getElementById('new-order-d-collection').value.trim();
    var dPhone = document.getElementById('new-order-d-phone').value.trim();
    var dArea = document.getElementById('new-order-d-area').value.trim();
    var dBlock = document.getElementById('new-order-d-block').value.trim();
    var dRoad = document.getElementById('new-order-d-road').value.trim();
    var dHouse = document.getElementById('new-order-d-house').value.trim();
    var dType = document.getElementById('new-order-d-type').value.trim();
    var dLink = document.getElementById('new-order-d-link').value.trim();

    var price = document.getElementById('new-order-price').value.trim();
    var method = document.getElementById('new-order-method').value;

    if(!uPhoneRaw || !pArea || !dArea || !pPhone || !dPhone || !price) {
        return alert("الرجاء إكمال جميع الحقول الإجبارية (هاتف الزبون، الأجرة، ومناطق وأرقام الاستلام والتسليم).");
    }

    var cleanUPhoneRaw = uPhoneRaw.replace(/^0+/, '');
    var uPhone = uCountryCode + cleanUPhoneRaw;

    var finalCollection = dCollection ? parseFloat(dCollection).toFixed(3) : "";

    if(confirm(`سيتم إرسال الطلب للزبون (${uPhone}):\nأجرة التوصيل: ${price} د.ب\nالتحصيل (المنتج): ${finalCollection || '0'} د.ب\nطريقة الدفع: ${method === 'Cash' ? 'كاش' : 'بنفت'}\nهل أنت متأكد؟`)) {
        
        var orderId = "ORD" + Date.now();

        var newOrder = {
            id: orderId,          
            user: uPhone,         
            productCategory: pCategory,
            phone: pPhone,        
            pArea: pArea,         
            pBlock: pBlock,       
            pRoad: pRoad,         
            pHouse: pHouse,       
            pType: pType,         
            pPhone: pPhone,       
            pLink: pLink,         
            pickup: pLink || "",  
            dArea: dArea,         
            dBlock: dBlock,       
            dRoad: dRoad,         
            dHouse: dHouse,       
            dType: dType,         
            dPhone: dPhone,       
            dLink: dLink,         
            dropoff: dLink || "", 
            price: price,         
            collectionAmount: finalCollection, 
            method: method,       
            status: 'waiting', 
            timestamp: Date.now(),
            isBundle: false, 
            proofImage: '',
            deliveries: [{        
                dArea: dArea,
                dBlock: dBlock,
                dRoad: dRoad,
                dHouse: dHouse,
                dType: dType,
                dPhone: dPhone,
                dLink: dLink,
                dCollection: finalCollection,
                dropoff: dLink || "",
                method: method
            }]
        };

        db.ref('orders/' + orderId).set(newOrder).then(() => {
            alert("✅ تم إنشاء الطلب بنجاح وهو الآن يظهر في تطبيق الزبون والمناديب!");
            logAdminAction("إنشاء طلب نيابة عن زبون", `الزبون: ${uPhone} | السعر: ${price} | التحصيل: ${finalCollection || '0'} | الدفع: ${method} | الصنف: ${pCategory}`);
            
            document.querySelectorAll('#page-create-order input').forEach(inp => inp.value = '');
            document.getElementById('new-order-method').value = 'Cash'; 
            document.getElementById('new-order-p-category').value = 'غير محدد';
            
            switchPage('waiting'); 
        }).catch(err => alert("حدث خطأ أثناء الإنشاء: " + err.message));
    }
};

function renderDriversPage() {
    var pDriverHtml = '', aDriverHtml = '';
    var pDCount = 0, aDCount = 0;

    globalDrivers.forEach(d => {
        var driverOrders = globalOrders.filter(o => 
            (o.driver && String(o.driver) === String(d.phone)) || 
            (o.cancellations && o.cancellations[d.phone])
        );

        var completedOrdersCount = d.completedCount || 0;
        var canceledOrdersCount = d.canceledCount || 0;

        var driverComplaintsCount = globalComplaints.filter(c => c.driverPhone === d.phone).length;

        var w = parseFloat(d.wallet || 0).toFixed(3);
        
        var orderKeysStr = driverOrders.map(o => o.key.slice(-5)).join(" ");
        var searchStr = `${d.name} ${d.phone} ${orderKeysStr}`.toLowerCase();
        
        if(d.status === 'no') {
            pDCount++;
            pDriverHtml += `
            <div class="admin-card" data-search="${searchStr}" style="width: 100%; border: 1px solid #ffeeba;">
                <div class="card-header" style="background:#fff3cd; color:#856404; display:flex; justify-content:space-between; align-items:center; padding: 15px;">
                    <span style="font-weight:bold;"><i class="fas fa-user-clock"></i> طلب انضمام جديد</span>
                    <span style="color:var(--admin-accent); font-size:12px; font-weight:bold;">جديد (بانتظار الموافقة)</span>
                </div>
                <div class="card-body" style="padding: 15px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #eee; padding-bottom:10px; margin-bottom:10px;">
                        <span class="info-label" style="color:#666;">اسم المندوب:</span> 
                        <b style="font-size:16px; color:#333;">${d.name}</b>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #eee; padding-bottom:10px; margin-bottom:10px;">
                        <span class="info-label" style="color:#666;">رقم الهاتف:</span> 
                        <b dir="ltr" style="font-size:16px; color:#005EB8;">${d.phone}</b>
                    </div>
                    <button onclick="setDriverStatus('${d.phone}', '${d.name}', 'active')" class="btn-primary" style="background:var(--success); color:white; width:100%; margin-top:10px; padding:15px; border-radius:8px; border:none; font-weight:bold; cursor:pointer; font-size:16px; box-shadow: 0 4px 6px rgba(46, 204, 113, 0.2);">
                        <i class="fas fa-check-circle"></i> قبول وتفعيل الحساب
                    </button>
                </div>
            </div>`;
        } else {
            aDCount++;

            var currentIban = d.ibanNumber || '';
            var displayIbanText = currentIban;
            var isDeleted = d.ibanDeleted;
            var isMissing = !currentIban && !isDeleted;
            
            if (isDeleted) {
                displayIbanText = '<span style="color:#DA291C; font-weight:bold;">محذوف من المندوب ❌</span>';
            } else if (isMissing) {
                displayIbanText = '<span style="color:#999;">لا يوجد (غير مدرج)</span>';
            }

            var actionButtonsHtml = "";
            if (isDeleted || isMissing) {
                actionButtonsHtml = `<button class="btn-action" style="background:#f39c12; color:white; border:none; padding:8px 4px; width:45px; border-radius:4px; font-size:10px; font-weight:bold; cursor:pointer; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px;" onclick="promptEditBank('${d.phone}')"><i class="fas fa-plus"></i>إضافة</button>`;
            } else {
                actionButtonsHtml = `<button class="btn-action" style="background:#3498db; color:white; border:none; padding:8px 4px; width:45px; border-radius:4px; font-size:10px; font-weight:bold; cursor:pointer; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px;" onclick="copyIbanText('${currentIban}', this)"><i class="fas fa-copy"></i>نسخ</button>`;
            }

            var bankDisplayHtml = `
                <div style="background:#f4f6f9; padding:8px; border-radius:6px; margin-top:8px;">
                    <span class="info-label" style="display:block; margin-bottom:4px;">💳 الحساب البنكي (الآيبان):</span>
                    <button id="btn-show-bank-${d.phone}" class="btn-action" style="background:#8e44ad; color:white; font-size:11px; padding:5px 10px; border-radius:4px; border:none;" onclick="revealBankInfo('${d.phone}')"><i class="fas fa-lock"></i> إظهار / إدارة الحساب البنكي</button>
                    
                    <div id="bank-info-${d.phone}" style="display:none; margin-top:5px; background:#fff; border:1px solid #ddd; padding:8px; border-radius:4px;">
                        <div id="view-iban-div-${d.phone}" style="display:flex; justify-content:space-between; align-items:center;">
                            <div style="font-size:12px; line-height:1.6; word-break: break-all; margin-left: 5px;"><b style="color:#2980b9;">IBAN:</b> <span dir="ltr" id="display-iban-${d.phone}">${displayIbanText}</span></div>
                            ${actionButtonsHtml}
                        </div>
                        
                        <div id="edit-iban-div-${d.phone}" style="display:none; margin-top:5px;">
                            <input type="text" id="input-iban-${d.phone}" value="${isDeleted ? '' : currentIban}" placeholder="أدخل رقم الآيبان الجديد هنا..." dir="ltr" style="width:100%; padding:8px; border:1px solid #ccc; border-radius:4px; margin-bottom:8px; font-size:13px; text-align:left;">
                            <div style="display:flex; gap:5px;">
                                <button class="btn-action" style="flex:1; background:#27ae60; color:white; border:none; padding:8px; border-radius:4px; font-size:12px; font-weight:bold; cursor:pointer;" onclick="saveEditedBank('${d.phone}', '${d.name}')">حفظ ✅</button>
                                <button class="btn-action" style="flex:1; background:#95a5a6; color:white; border:none; padding:8px; border-radius:4px; font-size:12px; font-weight:bold; cursor:pointer;" onclick="cancelEditBank('${d.phone}')">إلغاء ❌</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            var toggleBtnHtml = d.status === 'active' 
                ? `<button class="btn-action" style="flex:1; background:#27ae60; color:white; font-weight:bold; border:2px solid #219653;" onclick="toggleSuspendDriver('${d.phone}', '${d.name}', 'active')"><i class="fas fa-pause-circle"></i> إيقاف مؤقت</button>`
                : `<button class="btn-action" style="flex:1; background:#f1c40f; color:#333; font-weight:bold; border:2px solid #f39c12;" onclick="toggleSuspendDriver('${d.phone}', '${d.name}', 'suspended')"><i class="fas fa-play-circle"></i> تفعيل الحساب</button>`;

            aDriverHtml += `
            <div class="admin-card" data-search="${searchStr}">
                <div class="card-header" style="background:#eef6ff; display:flex; justify-content:space-between; align-items:center; padding: 15px; border-bottom: 1px solid #dce9f5;">
                    <span style="color:#005EB8; font-weight:bold; font-size:16px;"><i class="fas fa-user-circle" style="margin-left: 5px;"></i> ${d.name}</span>
                    <span class="badge ${d.status === 'active' ? 'badge-success' : 'badge-warning'}" style="${d.status !== 'active' ? 'background:#f1c40f; color:#333;' : 'font-size:12px; padding:6px 12px;'}">${d.status === 'active' ? 'مفعل ✅' : 'موقوف مؤقتاً ⏸️'}</span>
                </div>
                <div class="card-body">
                    <div class="info-row"><span class="info-label">هاتف المندوب:</span> <span dir="ltr">${d.phone}</span></div>
                    <div class="info-row"><span class="info-label">الطلبات المكتملة:</span> <span style="color:var(--success); font-weight:bold;">${completedOrdersCount}</span></div>
                    <div class="info-row"><span class="info-label">الطلبات الملغاة:</span> <span style="color:var(--admin-accent); font-weight:bold;">${canceledOrdersCount}</span></div>
                    <div class="info-row"><span class="info-label">عدد البلاغات/الشكاوى:</span> <span style="color:#e67e22; font-weight:bold; font-size:14px;">${driverComplaintsCount}</span></div>
                    <div class="info-row"><span class="info-label">محفظة المندوب:</span> <b style="color:${w<0?'red':'green'}; font-size:15px;">${w} د.ب</b></div>
                    
                    ${bankDisplayHtml}
                    
                    <button class="btn-action btn-blue" style="margin-top:15px; display:flex; justify-content:space-between; align-items:center;" onclick="viewDriverOrders('${d.phone}')">
                        <span><i class="fas fa-folder-open"></i> الدخول لسجل المندوب</span>
                        <i class="fas fa-chevron-left"></i>
                    </button>
                    
                    <div style="display:flex; gap:10px; margin-top:10px;">
                        ${toggleBtnHtml}
                        <button class="btn-action" style="flex:1; background:#34495e; color:white; font-weight:bold; border:2px solid #2c3e50;" onclick="resetDriverWallet('${d.phone}', '${d.name}', ${w})">
                            <i class="fas fa-undo"></i> تصفير الرصيد 🔒
                        </button>
                    </div>
                </div>
            </div>`;
        }
    });

    document.getElementById('list-pending-drivers').innerHTML = pDCount ? pDriverHtml : '<p style="text-align:center;">لا يوجد مناديب معلقين</p>';
    document.getElementById('list-all-drivers').innerHTML = aDCount ? aDriverHtml : '<p style="text-align:center;">لا يوجد مناديب في النظام</p>';
    
    if(document.getElementById('search-drivers').value !== '') filterList('search-drivers', 'list-all-drivers');
}

window.revealBankInfo = function(phone) {
    verifySecurityPin('bank', ['3409', '3511'], "🔒 أدخل الرقم السري لإظهار الحساب البنكي للمندوب:", function() {
        document.getElementById('btn-show-bank-' + phone).style.display = 'none';
        document.getElementById('bank-info-' + phone).style.display = 'block';
    });
};

window.promptEditBank = function(phone) {
    verifySecurityPin('bank', ['3409', '3511'], "🔒 أدخل الرقم السري لإضافة/تعديل الحساب البنكي للمندوب:", function() {
        document.getElementById('view-iban-div-' + phone).style.display = 'none';
        document.getElementById('edit-iban-div-' + phone).style.display = 'block';
    });
};

window.resetDriverWallet = function(phone, dName, currentAmount) {
    verifySecurityPin('wallet', ['3409', '3511'], "🔒 أدخل الرقم السري للسماح بتصفير محفظة المندوب:", function() {
        if(confirm(`هل أنت متأكد من تصفير محفظة المندوب ( ${dName} )؟\nالرصيد الحالي هو: ${currentAmount} د.ب\n\n(يُفضل استخدام هذا الزر بعد تحويل المبلغ لحسابه البنكي)`)) {
            db.ref('drivers/' + phone).update({ wallet: 0 }).then(() => {
                var exactTime = Date.now(); 
                if(currentAmount !== 0) {
                    db.ref("wallet_logs").push({
                        phone: phone,
                        type: "driver",
                        amount: Math.abs(currentAmount),
                        isAdd: currentAmount < 0,
                        reason: `تصفير المحفظة من قِبل الإدارة (الإداري: ${currentAdminName || currentAdminPhone})`, 
                        timestamp: exactTime
                    });
                }

                alert("تم تصفير محفظة المندوب بنجاح 💸✅");
                
                db.ref('admin_logs').push({
                    adminPhone: currentAdminPhone,
                    adminName: currentAdminName || 'غير معروف',
                    action: "تصفير محفظة",
                    details: `تم تصفير محفظة المندوب ${dName} (${phone}) من مبلغ ${currentAmount} د.ب إلى 0 د.ب.`,
                    timestamp: exactTime
                });
            });
        }
    });
};

window.copyIbanText = function(text, btnElement) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(function() {
        var originalHtml = '<i class="fas fa-copy"></i>نسخ';
        btnElement.innerHTML = '<i class="fas fa-check"></i>تم';
        btnElement.style.background = '#27ae60';
        setTimeout(function() {
            btnElement.innerHTML = originalHtml;
            btnElement.style.background = '#3498db';
        }, 2000);
    }).catch(function(err) {
        alert("لم ينجح النسخ، الرجاء المحاولة مرة أخرى.");
    });
};

window.cancelEditBank = function(phone) {
    document.getElementById('view-iban-div-' + phone).style.display = 'flex';
    document.getElementById('edit-iban-div-' + phone).style.display = 'none';
};

window.saveEditedBank = function(phone, dName) {
    var newIban = document.getElementById('input-iban-' + phone).value.trim();
    if(!newIban) return alert("الرجاء إدخال رقم آيبان جديد، أو اضغط إلغاء إذا كنت لا تريد الإضافة.");

    if(confirm("هل أنت متأكد من حفظ رقم الآيبان الجديد للمندوب؟")) {
        db.ref('drivers/' + phone).update({ 
            ibanNumber: newIban,
            ibanDeleted: null 
        }).then(() => {
            alert("تم حفظ الآيبان بنجاح ✅");
            logAdminAction("تعديل آيبان المندوب", `تم تعديل/إضافة آيبان للمندوب ${dName} (${phone}).`);
        }).catch(err => {
            alert("حدث خطأ أثناء محاولة الحفظ.");
        });
    }
};

window.setDriverStatus = function(phone, dName, newStatus) {
    if(confirm("تفعيل حساب المندوب والسماح له بالدخول؟")) { 
        db.ref('drivers/' + phone).update({ status: newStatus }).then(()=>{
            logAdminAction("قبول مندوب جديد", `تم قبول وتفعيل المندوب الجديد ${dName} (${phone}).`);
        }); 
    }
};

window.toggleSuspendDriver = function(phone, dName, currentStatus) {
    var newStatus = currentStatus === 'active' ? 'suspended' : 'active';
    var msg = currentStatus === 'active' 
        ? "تنبيه: هل تريد إيقاف حساب هذا المندوب مؤقتاً؟ (لن يتمكن من الدخول واستلام الطلبات)" 
        : "هل تريد إعادة تفعيل حساب هذا المندوب ليعود للعمل؟";
        
    if(confirm(msg)) { 
        db.ref('drivers/' + phone).update({ status: newStatus }).then(()=>{
            var statusStr = newStatus === 'active' ? 'تفعيل' : 'توقيف';
            logAdminAction(`${statusStr} حساب مندوب`, `تم ${statusStr} حساب المندوب ${dName} (${phone}).`);
        }); 
    }
};

window.viewDriverOrders = function(phone) {
    var driver = globalDrivers.find(d => d.phone === phone);
    if(!driver) return;
    
    document.getElementById('driver-details-title').innerText = "سجل طلبات: " + driver.name;
    document.getElementById('list-driver-orders-details').setAttribute('data-active-phone', phone);
    
    var driverOrders = globalOrders.filter(o => 
        (o.driver && String(o.driver) === String(phone)) || 
        (o.cancellations && o.cancellations[phone])
    );

    var ordersHtml = "";
    if(driverOrders.length === 0) {
        ordersHtml = '<p style="text-align:center; color:#888; padding:20px;">لا توجد طلبات لهذا المندوب في النظام</p>';
    } else {
        ordersHtml = driverOrders.map(o => {
            var time = formatTimeFlip(o.timestamp);
            var priceDisplay = o.price ? parseFloat(o.price).toFixed(3) + ' د.ب' : 'غير مسعر';
            var statColor = "#888"; var statText = o.status;
            var sLower = (o.status || '').toLowerCase();
            
            var isCancelledByContext = o.cancellations && o.cancellations[phone] && o.driver !== phone;

            if(isCancelledByContext) { statColor = "var(--admin-accent)"; statText = "ألغاه المندوب ❌"; }
            else if(sLower.includes('finish') || sLower.includes('complet')) { statColor = "var(--success)"; statText = "مكتمل ✅"; }
            else if(sLower.includes('cancel') || sLower === 'ملغي') { statColor = "var(--admin-accent)"; statText = "ملغي من الإدارة ❌"; }
            else if(sLower.includes('accept') || sLower.includes('pick')) { statColor = "var(--admin-primary)"; statText = "قيد التنفيذ 🔄"; }
            else if(sLower.includes('wait')) { statColor = "#f39c12"; statText = "تخلى عنه (بانتظار مندوب) ⏳"; }

            return `
            <div style="background:#fdfdfd; border:1px solid #e1e8ef; border-radius:12px; margin-bottom:12px; box-shadow:0 1px 4px rgba(0,0,0,0.05); overflow:hidden;">
                <div style="padding:15px; cursor:pointer; display:flex; justify-content:space-between; align-items:center; background:#fff;" onclick="openOrderModal('${o.key}')">
                    <div>
                        <b style="font-size:14px; color:#333;">طلب #${o.key.slice(-5)}</b>
                        <div style="font-size:11px; color:#888; margin-top:4px;"><i class="fas fa-clock"></i> ${time}</div>
                    </div>
                    <div style="text-align:left;">
                        <span style="font-size:12px; font-weight:bold; color:white; background:${statColor}; padding:4px 8px; border-radius:6px; display:inline-block; margin-bottom:5px;">${statText}</span>
                        <div><b style="color:var(--admin-primary); font-size:13px;">${priceDisplay}</b></div>
                    </div>
                    <i class="fas fa-eye" title="عرض تفاصيل الطلب" style="color:#aaa; margin-right:5px; margin-left:10px;"></i>
                </div>
            </div>`;
        }).join('');
    }
    
    document.getElementById('list-driver-orders-details').innerHTML = ordersHtml;
    switchPage('driver-details');
};

function renderUsersPage() {
    var usersHtml = ''; var uCount = 0;
    globalUsers.forEach(u => {
        uCount++;
        var jDate = formatTimeFlip(u.createdAt);
        
        var completedOrdersCount = u.completedCount || 0;
        var canceledOrdersCount = u.canceledCount || 0;
        var totalOrdersCount = u.totalOrdersCount || (completedOrdersCount + canceledOrdersCount);
        
        var uWallet = parseFloat(u.wallet || 0).toFixed(3);

        var isSuspended = (u.status === 'suspended');
        var statusBadge = isSuspended ? '<span class="badge badge-danger" style="margin-right:10px; font-size:12px; padding:5px 10px;">موقوف ❌</span>' : '<span class="badge badge-success" style="margin-right:10px; font-size:12px; padding:5px 10px;">نشط ✅</span>';
        var suspendBtnHtml = isSuspended
            ? `<button class="btn-action" style="background:#27ae60; color:white; font-weight:bold; margin-top:10px; padding:12px;" onclick="toggleUserStatus('${u.key}', 'suspended')"><i class="fas fa-play-circle"></i> تفعيل حساب الزبون</button>`
            : `<button class="btn-action" style="background:#DA291C; color:white; font-weight:bold; margin-top:10px; padding:12px;" onclick="toggleUserStatus('${u.key}', 'active')"><i class="fas fa-pause-circle"></i> توقيف حساب الزبون</button>`;

        usersHtml += `<div class="admin-card">
            <div class="card-header" style="background:#eef6ff; display:flex; justify-content:space-between; align-items:center; padding: 15px; border-bottom: 1px solid #dce9f5;">
                <span style="color:#005EB8; font-weight:bold; font-size:16px;"><i class="fas fa-user" style="margin-left: 5px;"></i> ${u.name || 'غير متوفر'}</span>
                ${statusBadge}
            </div>
            <div class="card-body">
                <div class="info-row"><span class="info-label">هاتف الزبون:</span> <span dir="ltr" style="font-weight:bold;">${u.key}</span></div>
                <div class="info-row"><span class="info-label">تاريخ الانضمام:</span> <span style="font-size:12px;">${jDate}</span></div>
                <div class="info-row"><span class="info-label">إجمالي الطلبات المُرسلة:</span> <span style="color:#0fbcf9; font-weight:bold;">${totalOrdersCount}</span></div>
                <div class="info-row"><span class="info-label">عدد الطلبات الملغاة:</span> <span style="color:var(--admin-accent); font-weight:bold;">${canceledOrdersCount}</span></div>
                
                <div style="background:#f0f7ff; border:1px solid #cce5ff; padding:10px; border-radius:6px; margin-top:10px;">
                    <div class="info-row" style="margin-bottom:0;"><span class="info-label">الرصيد في المحفظة:</span> <b style="color:#27ae60; font-size:15px;">${uWallet} د.ب</b></div>
                </div>
                
                <button class="btn-action" style="background:#f1c40f; color:#333; font-weight:bold; margin-top:10px; padding:12px; border:2px solid #f39c12; width:100%;" onclick="promptAddUserWallet('${u.key}', '${u.name}', ${uWallet})">
                    <i class="fas fa-plus-circle"></i> إضافة مبلغ لمحفظة الزبون 🔒
                </button>
                
                <div style="display:flex; flex-direction:column; gap:8px; margin-top:15px; border-top:1px dashed #ddd; padding-top:10px;">
                    ${suspendBtnHtml}
                    <button class="btn-action btn-dark" onclick="viewCustomerOrders('${u.key}', '${u.name}')"><i class="fas fa-folder-open"></i> الدخول لسجل طلبات الزبون</button>
                </div>
            </div>
        </div>`;
    });
    
    document.getElementById('list-all-customers').innerHTML = uCount ? usersHtml : '<p style="text-align:center;">لا يوجد زبائن مسجلين</p>';
    if(document.getElementById('search-customers').value !== '') filterList('search-customers', 'list-all-customers');
}

window.promptAddUserWallet = function(phone, name, currentBal) {
    verifySecurityPin('user_wallet', ['3409', '3511'], "🔒 أدخل الرقم السري للسماح بإضافة رصيد لمحفظة الزبون:", function() {
        var amount = prompt(`الرصيد الحالي للزبون (${name || phone}) هو: ${currentBal} د.ب\nكم المبلغ الذي تريد إضافته للمحفظة؟ (أدخل الرقم فقط)`);
        if (amount === null || amount.trim() === "") return;
        
        var parsedAmount = parseFloat(amount);
        if (isNaN(parsedAmount) || parsedAmount <= 0) return alert("مبلغ غير صحيح. الرجاء إدخال أرقام فقط أكبر من الصفر.");
        
        if (confirm(`تأكيد: هل أنت متأكد من إضافة ${parsedAmount.toFixed(3)} د.ب كهدية/تعويض في محفظة الزبون؟`)) {
            var newBalance = parseFloat(currentBal) + parsedAmount;
            db.ref('users/' + phone).update({ wallet: newBalance }).then(() => {
                
                var exactTime = Date.now(); 

                db.ref("wallet_logs").push({
                    phone: phone,
                    type: "user",
                    amount: parsedAmount,
                    isAdd: true,
                    reason: `إضافة رصيد من الإدارة (الإداري: ${currentAdminName || currentAdminPhone})`, 
                    timestamp: exactTime
                });

                alert("تم إضافة الرصيد بنجاح! 💰✅");

                db.ref('admin_logs').push({
                    adminPhone: currentAdminPhone,
                    adminName: currentAdminName || 'غير معروف',
                    action: "إضافة رصيد لزبون",
                    details: `تم إضافة مبلغ ${parsedAmount.toFixed(3)} د.ب لمحفظة الزبون ${phone}.`,
                    timestamp: exactTime
                });
            });
        }
    });
};

window.viewCustomerOrders = function(phone, name) {
    document.getElementById('customer-details-title').innerText = "طلبات الزبون: " + (name || phone);
    document.getElementById('list-customer-orders-details').setAttribute('data-active-phone', phone);
    document.getElementById('list-customer-orders-details').setAttribute('data-active-name', name);
    
    var userOrders = globalOrders.filter(o => o.user === phone);
    var ordersHtml = "";
    
    if(userOrders.length === 0) {
        ordersHtml = '<p style="text-align:center; padding:20px; color:#888;">لم يقم بطلب أي شيء بعد</p>';
    } else {
        ordersHtml = userOrders.map(o => buildMiniOrderCard(o)).join('');
    }
    
    document.getElementById('list-customer-orders-details').innerHTML = ordersHtml;
    switchPage('customer-details');
}

window.toggleUserStatus = function(phone, currentStatus) {
    var newStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    var msg = currentStatus === 'suspended' 
        ? "هل تريد إعادة تفعيل حساب هذا الزبون ليعود للعمل في التطبيق؟"
        : "تنبيه: هل أنت متأكد من توقيف حساب هذا الزبون؟ (لن يتمكن من الدخول أو طلب رمز OTP نهائياً)";
        
    if(confirm(msg)) { 
        db.ref('users/' + phone).update({ status: newStatus }).then(() => {
            alert("تم تحديث حالة حساب الزبون بنجاح.");
            var statStr = newStatus === 'active' ? 'تفعيل' : 'توقيف';
            logAdminAction(`${statStr} زبون`, `تم ${statStr} حساب الزبون ذو الرقم: ${phone}`);
        }); 
    }
};

function buildMiniOrderCard(o) {
    var time = formatTimeFlip(o.timestamp);
    var priceDisplay = o.price ? parseFloat(o.price).toFixed(3) + ' د.ب' : 'غير مسعر';
    
    var statColor = "#888"; var statText = o.status;
    var sLower = (o.status || '').toLowerCase();
    
    if(sLower.includes('finish') || sLower.includes('complet')) { statColor = "var(--success)"; statText = "مكتمل ✅"; }
    else if(sLower.includes('cancel') || sLower === 'ملغي') { statColor = "var(--admin-accent)"; statText = "ملغي ❌"; }
    else if(sLower.includes('accept') || sLower.includes('pick')) { statColor = "var(--admin-primary)"; statText = "قيد التنفيذ 🔄"; }
    else if(sLower.includes('wait')) { statColor = "#f39c12"; statText = "بانتظار مندوب ⏳"; }
    else if(sLower === 'pending_pricing') { statColor = "#8e44ad"; statText = "بانتظار التسعير 💲"; }

    return `
    <div style="background:#fdfdfd; border:1px solid #e1e8ef; border-radius:8px; padding:12px; margin-bottom:12px; box-shadow:0 1px 3px rgba(0,0,0,0.05); cursor:pointer;" onclick="openOrderModal('${o.key}')">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #eee; padding-bottom:6px; margin-bottom:8px;">
            <b style="font-size:13px; color:#333;">طلب #${o.key.slice(-5)}</b>
            <span style="font-size:12px; font-weight:bold; color:white; background:${statColor}; padding:4px 8px; border-radius:4px;">${statText}</span>
        </div>
        <div style="display:flex; justify-content:space-between; margin-bottom:10px; font-size:12px; color:#666;">
            <span><i class="fas fa-clock"></i> ${time}</span>
            <b style="color:#333;">الأجرة: ${priceDisplay}</b>
        </div>
        <div style="text-align:center; color:var(--admin-accent); font-size:11px; margin-top:5px;"><i class="fas fa-eye"></i> اضغط لعرض تفاصيل الطلب والدفع</div>
    </div>`;
}

// --- معالجة روابط الخرائط وتجميع البيانات للطلبات ---
function buildDeliveryDetailsForAdmin(o, isMini = false) {
    var html = '';
    var deliveries = [];
    if (o.isBundle && o.deliveries) {
        deliveries = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
    } else {
        deliveries = [{ dArea: o.dArea, dPhone: o.dPhone, dBlock: o.dBlock, dRoad: o.dRoad, dHouse: o.dHouse, dType: o.dType, dLink: o.dLink, method: o.method, dropoff: o.dropoff, lat: o.lat, lng: o.lng, dCollection: o.collectionAmount }];
    }
    
    var fontSize = isMini ? '12px' : '13px'; var padding = isMini ? '10px' : '12px';

    deliveries.forEach((del, i) => {
        var cAmt = parseFloat(del.dCollection || del.collectionAmount || 0).toFixed(3);
        var finalMapLink = del.dropoff ? del.dropoff : (del.lat && del.lng ? `http://googleusercontent.com/maps.google.com/?q=${del.lat},${del.lng}` : '');
        var dropoffMapBtn = finalMapLink ? `<a href="${finalMapLink}" target="_blank" style="display:block; text-align:center; margin-top:8px; padding:8px; background:var(--success); color:white; text-decoration:none; border-radius:6px; font-weight:bold; font-size:${fontSize};"><i class="fas fa-map-marker-alt"></i> فتح موقع التسليم (الخريطة) 📍</a>` : '<p style="text-align:center; color:#888; font-size:11px; margin-top:5px;">بدون GPS</p>';

        if(isMini) {
            html += `<div style="background:#f0fff4; padding:${padding}; border-radius:6px; margin-bottom:5px; font-size:${fontSize}; border: 1px solid #c8e6c9;"><b style="color:var(--success); display:block; margin-bottom:8px;"><i class="fas fa-home"></i> بيانات التسليم ${deliveries.length > 1 ? (i+1) : ''} بالكامل:</b><div style="margin-bottom:4px;"><b>المنطقة:</b> ${del.dArea || o.dArea || '-'} | <b>المجمع:</b> ${del.dBlock || o.dBlock || '-'} | <b>الطريق:</b> ${del.dRoad || o.dRoad || '-'}</div><div style="margin-bottom:4px;"><b>المنزل:</b> ${del.dHouse || o.dHouse || '-'} | <b>الشقة/النوع:</b> ${del.dType || o.dType || '-'}</div><div style="margin-bottom:4px;"><b>هاتف الزبون (التسليم):</b> <span dir="ltr" style="font-weight:bold;">${del.dPhone || o.dPhone || '-'}</span></div><div style="margin-bottom:4px;"><b>التحصيل:</b> <span style="color:var(--admin-accent); font-weight:bold;">${cAmt} د.ب</span></div><div style="margin-bottom:4px;"><b>طريقة الدفع:</b> ${del.method || o.method || '-'}</div>${del.dLink ? `<div style="margin-top:4px;"><a href="${del.dLink}" target="_blank" style="color:#0fbcf9; text-decoration:underline;">رابط يدوي مرفق للتسليم</a></div>` : ''}${dropoffMapBtn}</div>`;
        } else {
            html += `<div style="background:#f0fff4; padding:${padding}; border-radius:8px; margin-bottom:10px; border:1px solid #c8e6c9;"><b style="font-size:13px; color:var(--success); display:block; margin-bottom:8px;"><i class="fas fa-home"></i> بيانات التسليم ${deliveries.length > 1 ? (i+1) : ''}:</b><div class="info-row"><span class="info-label">المنطقة:</span> <span>${del.dArea || o.dArea || '-'}</span></div><div class="info-row"><span class="info-label">المجمع:</span> <span>${del.dBlock || o.dBlock || '-'}</span></div><div class="info-row"><span class="info-label">الطريق:</span> <span>${del.dRoad || o.dRoad || '-'}</span></div><div class="info-row"><span class="info-label">رقم المنزل:</span> <span>${del.dHouse || o.dHouse || '-'}</span></div><div class="info-row"><span class="info-label">الشقة/النوع:</span> <span>${del.dType || o.dType || '-'}</span></div><div class="info-row"><span class="info-label">رقم الهاتف:</span> <span dir="ltr" style="font-weight:bold;">${del.dPhone || o.dPhone || '-'}</span></div><div class="info-row"><span class="info-label">التحصيل:</span> <span style="color:var(--admin-accent); font-weight:bold;">${cAmt} د.ب</span></div><div class="info-row"><span class="info-label">طريقة الدفع:</span> <span style="color:#3c40c6; font-weight:bold;">${del.method || o.method || 'لم يحدد بعد'}</span></div>${del.dLink ? `<div style="margin-top:8px; text-align:center;"><a href="${del.dLink}" target="_blank" style="color:#0fbcf9; font-size:13px; text-decoration:underline; font-weight:bold;"><i class="fas fa-link"></i> الرابط اليدوي المرفق</a></div>` : ''}${dropoffMapBtn}</div>`;
        }
    });
    return html;
}

window.submitPricing = function(orderId) {
    var pr = document.getElementById('price-input-' + orderId).value;
    if(!pr || pr <= 0) return alert("الرجاء إدخال تسعيرة صحيحة");
    if(confirm(`هل أنت متأكد من تسعير الطلب بـ ${pr} د.ب؟`)) {
        db.ref('orders/' + orderId).update({ price: pr, status: 'priced' }).then(() => {
            alert("تم التسعير بنجاح، الزبون سيقوم بالدفع الآن.");
            logAdminAction("تسعير طلب خارجي", `تم تسعير الطلب #${orderId.slice(-5)} بمبلغ ${pr} د.ب`);
        });
    }
};

window.filterList = function(inputId, listId) {
    var input = document.getElementById(inputId).value.toLowerCase();
    var list = document.getElementById(listId);
    if(!list) return;
    var cards = list.getElementsByClassName('admin-card');
    
    for (var i = 0; i < cards.length; i++) {
        var searchableText = (cards[i].getAttribute('data-search') || "") + " " + cards[i].innerText.toLowerCase();
        if (searchableText.includes(input)) { cards[i].style.display = ""; } 
        else { cards[i].style.display = "none"; }
    }
};

// ==========================================
// قسم مركز التقارير والملفات (PDF) - المطور (نظام الصفحات)
// ==========================================

window.switchReportTab = function(tabId) {
    document.querySelectorAll('#page-reports .btn-action').forEach(btn => {
        btn.classList.remove('active');
        btn.style.background = '#ecf0f1';
        btn.style.color = '#333';
    });
    
    var activeBtn = document.getElementById('btn-rep-' + tabId);
    if (activeBtn) {
        activeBtn.classList.add('active');
        activeBtn.style.background = '#005EB8';
        activeBtn.style.color = 'white';
    }

    document.getElementById('report-sec-orders').style.display = 'none';
    document.getElementById('report-sec-drivers').style.display = 'none';
    document.getElementById('report-sec-customers').style.display = 'none';

    document.getElementById('report-sec-' + tabId).style.display = 'block';
};

window.toggleDriverReportInputs = function() {
    var repType = document.getElementById('driver-report-type').value;
    var driverSelectDiv = document.getElementById('rep-driver-select-div');
    var monthSelectDiv = document.getElementById('rep-driver-month-div');

    if(repType === 'all_drivers') {
        driverSelectDiv.style.display = 'none';
        monthSelectDiv.style.display = 'none';
    } else if (repType === 'complaints') {
        driverSelectDiv.style.display = 'none';
        monthSelectDiv.style.display = 'block';
    } else if (repType === 'driver_finance') {
        driverSelectDiv.style.display = 'block';
        monthSelectDiv.style.display = 'block';
    }
};

window.triggerDriverReport = function() {
    var repType = document.getElementById('driver-report-type').value;
    generateReport(repType);
};

window.populateDriversForReports = function() {
    var select = document.getElementById('report-driver-select');
    if(!select) return;
    select.innerHTML = '<option value="">-- اختر المندوب --</option>';
    globalDrivers.forEach(d => {
        select.innerHTML += `<option value="${d.phone}">${d.name} (${d.phone})</option>`;
    });
};

// --- إضافات قسم تقارير الزبائن ---
window.populateCustomersForReports = function() {
    var select = document.getElementById('report-customer-select');
    if(!select) return;
    select.innerHTML = '<option value="">-- اختر الزبون --</option>';
    globalUsers.forEach(u => {
        select.innerHTML += `<option value="${u.key}">${u.name || 'بدون اسم'} (${u.key})</option>`;
    });
};

window.toggleCustomerReportInputs = function() {
    var repType = document.getElementById('customer-report-type').value;
    var customerSelectDiv = document.getElementById('rep-customer-select-div');

    if(repType === 'customer_orders') {
        customerSelectDiv.style.display = 'block';
    } else {
        customerSelectDiv.style.display = 'none';
    }
};

window.triggerCustomerReport = function() {
    var repType = document.getElementById('customer-report-type').value;
    generateReport(repType);
};

function isSameMonth(timestamp, yearMonthStr) {
    if (!timestamp || !yearMonthStr) return false;
    var d = new Date(timestamp);
    var month = (d.getMonth() + 1).toString().padStart(2, '0');
    var year = d.getFullYear();
    return `${year}-${month}` === yearMonthStr;
}

window.generateReport = function(type) {
    var monthVal = '';
    var driverPhone = '';

    if (type === 'orders') {
        monthVal = document.getElementById('report-month-orders').value;
        if (!monthVal) return alert("الرجاء تحديد الشهر والسنة من القائمة!");
    } else if (type === 'driver_finance') {
        monthVal = document.getElementById('report-month-drivers').value;
        driverPhone = document.getElementById('report-driver-select').value;
        if (!driverPhone) return alert("الرجاء اختيار المندوب!");
        if (!monthVal) return alert("الرجاء تحديد الشهر!");
    } else if (type === 'complaints') {
        monthVal = document.getElementById('report-month-drivers').value;
        if (!monthVal) return alert("الرجاء تحديد الشهر!");
    }

    var contentHtml = '';
    var reportTitle = '';
    var generatedDate = new Date().toLocaleString('ar-EG');

    var headerHtml = `
        <style>
            .pdf-container { direction: rtl; text-align: right; font-family: Tahoma, Arial, sans-serif; }
            .pdf-header { text-align: center; border-bottom: 3px solid #34495e; padding-bottom: 15px; margin-bottom: 25px; }
            .pdf-logo { font-size: 24px; font-weight: bold; color: #34495e; margin-bottom: 5px; }
            .pdf-title { font-size: 18px; color: #2c3e50; margin-bottom: 5px; }
            .pdf-date { font-size: 12px; color: #7f8c8d; }
            .pdf-table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            .pdf-table th { background: #f4f6f9; border: 1px solid #ccc; padding: 10px; font-size: 13px; text-align: center; }
            .pdf-table td { border: 1px solid #eee; padding: 10px; font-size: 12px; text-align: center; }
            .pdf-summary { background: #34495e; color: white; padding: 15px; border-radius: 8px; margin-bottom: 25px; display: flex; justify-content: space-around; font-weight: bold; }
            
            .pdf-card { page-break-inside: avoid; break-inside: avoid; border: 2px solid #34495e; border-radius: 8px; margin-bottom: 20px; padding: 15px; background: #fff; font-size: 13px; }
            .info-text { margin-bottom: 5px; line-height: 1.5; }
        </style>
        <div class="pdf-container">
            <div class="pdf-header">
                <div class="pdf-logo">BAHRAIN DELIVERY | الإدارة المركزية</div>
                <div class="pdf-title" id="pdf-dynamic-title"></div>
                <div class="pdf-date">تاريخ إصدار التقرير: ${generatedDate}</div>
            </div>
    `;

    // 1. تقرير كل الطلبات
    if (type === 'orders') {
        reportTitle = `السجل التفصيلي الشامل للطلبات - شهر (${monthVal})`;
        var ordersHtml = '';
        var count = 0, totalDelivery = 0, totalCollection = 0;

        globalOrders.forEach(o => {
            if (isSameMonth(o.timestamp, monthVal)) {
                count++;
                var stat = (o.status==='finished'||o.status==='completed') ? 'مكتمل ✅' : (o.status.includes('cancel')||o.status==='ملغي' ? 'ملغي ❌' : o.status);
                var price = parseFloat(o.price || 0);
                
                var collection = 0;
                var delList = [];
                if (o.isBundle && o.deliveries) {
                    delList = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
                    delList.forEach(d => { collection += parseFloat(d.dCollection || d.collectionAmount || 0); });
                } else {
                    collection = parseFloat(o.collectionAmount || 0);
                    delList = [o];
                }
                
                totalDelivery += price;
                totalCollection += collection;

                var cat = o.productCategory || o.pItemType || 'غير محدد';
                
                var pMethod = o.method || o.paymentMethod || 'غير محدد';
                if ((pMethod === 'غير محدد' || pMethod === 'wallet' || pMethod === '') && o.isBundle && delList.length > 0) {
                    if (delList[0].method && delList[0].method !== 'wallet') {
                        pMethod = delList[0].method;
                    }
                }
                var displayMethod = pMethod;
                var wAmt = parseFloat(o.walletDiscount || o.walletAmount || 0);
                if(wAmt > 0 && pMethod.toLowerCase() !== 'wallet') {
                    displayMethod = 'محفظة + ' + (pMethod.toLowerCase().includes('benefit') || pMethod === 'بنفت' ? 'بنفت 💳' : 'كاش 💵');
                } else if(pMethod.toLowerCase().includes('cash') || pMethod === 'كاش') { displayMethod = 'كاش 💵'; }
                else if(pMethod.toLowerCase().includes('benefit') || pMethod === 'بنفت') { displayMethod = 'بنفت 💳'; }
                else if(pMethod.toLowerCase() === 'wallet') { displayMethod = 'محفظة 💰'; }

                var proofHtml = o.proofImage ? `<div style="text-align:right; margin-top:10px;"><img src="${o.proofImage}" style="max-height:120px; max-width:100%; border-radius:6px; border:1px solid #ccc;"></div>` : '<span style="color:#999;">لم يتم إرفاق إيصال</span>';

                var delDetailsHtml = '';
                delList.forEach((d, idx) => {
                    var cAmt = parseFloat(d.dCollection || d.collectionAmount || 0).toFixed(3);
                    delDetailsHtml += `
                    <div style="background:#f0fff4; padding:10px; border:1px solid #c8e6c9; border-radius:6px; margin-bottom:10px;">
                        <b style="color:#27ae60; display:block; margin-bottom:5px;">🏠 بيانات التسليم ${delList.length > 1 ? (idx + 1) : ''}:</b>
                        <div class="info-text">المنطقة: ${d.dArea || o.dArea || '-'} | المجمع: ${d.dBlock || o.dBlock || '-'}</div>
                        <div class="info-text">الطريق: ${d.dRoad || o.dRoad || '-'} | المبنى: ${d.dHouse || o.dHouse || '-'} | الشقة: ${d.dType || o.dType || '-'}</div>
                        <div class="info-text"><b>هاتف المستلم:</b> <span dir="ltr">${d.dPhone || o.dPhone || '-'}</span></div>
                        <div class="info-text"><b>مبلغ التحصيل (للتسليمة):</b> <span style="color:#e67e22; font-weight:bold;">${cAmt} د.ب</span></div>
                    </div>`;
                });

                ordersHtml += `
                <div class="pdf-card">
                    <div style="background: #eef6ff; padding: 10px; border-bottom: 2px solid #3498db; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: center; border-radius: 6px 6px 0 0;">
                        <b style="font-size:16px; color:#2c3e50;">طلب #${o.key.slice(-5)} ${o.isBundle ? `(مجمع - ${delList.length})` : ''}</b>
                        <span style="color:#555;">التاريخ: ${formatTimeFlip(o.timestamp)}</span>
                        <b style="background:#fff; padding:4px 8px; border-radius:4px; border:1px solid #ccc; color:#333;">الحالة: ${stat}</b>
                    </div>

                    <div style="display: flex; justify-content: space-between; gap: 15px;">
                        <div style="width: 48%;">
                            <b style="color:#34495e; border-bottom:1px dashed #ccc; display:inline-block; margin-bottom:8px;">📌 بيانات عامة والمالية:</b>
                            <div class="info-text"><b>هاتف الزبون:</b> <span dir="ltr">${o.user || '-'}</span></div>
                            <div class="info-text"><b>المندوب المنفذ:</b> ${o.driverName || 'غير محدد'} (${o.driver || '-'})</div>
                            <div class="info-text"><b>محتوى المنتج:</b> ${cat}</div>
                            <div class="info-text"><b>طريقة الدفع:</b> <span style="background:#f1c40f; color:#333; padding:2px 6px; border-radius:4px;">${displayMethod}</span></div>
                            <div class="info-text"><b>أجرة التوصيل:</b> <span style="color:#2980b9; font-weight:bold;">${price.toFixed(3)} د.ب</span></div>
                            <div class="info-text"><b>إجمالي مبلغ التحصيل (للمتجر):</b> <span style="color:#e67e22; font-weight:bold;">${collection.toFixed(3)} د.ب</span></div>
                            <div class="info-text"><b>مرفقات الزبون:</b><br>${proofHtml}</div>
                        </div>
                        
                        <div style="width: 48%;">
                            <div style="background:#fff5f5; padding:10px; border:1px solid #ffcccc; border-radius:6px; margin-bottom:10px;">
                                <b style="color:#DA291C; display:block; margin-bottom:5px;">📍 بيانات الاستلام:</b>
                                <div class="info-text">المنطقة: ${o.pArea || '-'} | المجمع: ${o.pBlock || '-'}</div>
                                <div class="info-text">الطريق: ${o.pRoad || '-'} | المبنى: ${o.pHouse || '-'} | الشقة: ${o.pType || '-'}</div>
                                <div class="info-text"><b>هاتف المحل:</b> <span dir="ltr">${o.pPhone || '-'}</span></div>
                            </div>
                            
                            ${delDetailsHtml}
                        </div>
                    </div>
                </div>`;
            }
        });

        if(count === 0) return alert("لا توجد بيانات لهذا الشهر.");

        contentHtml = headerHtml + `
            <div class="pdf-summary">
                <span>إجمالي الطلبات: <b style="color:#f1c40f;">${count}</b></span>
                <span>إجمالي رسوم التوصيل: <b style="color:#0be881;">${totalDelivery.toFixed(3)} د.ب</b></span>
                <span>إجمالي مبالغ التحصيل: <b style="color:#ff9f43;">${totalCollection.toFixed(3)} د.ب</b></span>
            </div>
            ${ordersHtml}
            </div> `;
    }

    // 2. تقرير المندوب المالي
    else if (type === 'driver_finance') {
        var drvObj = globalDrivers.find(d => d.phone === driverPhone);
        var dName = drvObj ? drvObj.name : driverPhone;
        reportTitle = `الكشف المالي والعمليات للمندوب: ${dName} - شهر (${monthVal})`;
        
        var events = [];
        var totalAdd = 0;
        var totalSub = 0;

        globalOrders.forEach(o => {
            if (o.driver === driverPhone && (o.status==='finished'||o.status==='completed') && isSameMonth(o.finishedAt || o.timestamp, monthVal)) {
                
                var price = parseFloat(o.price || 0);
                var formulaProfit = 0;
                if (price > 0) {
                    let p = price; let cr = (p <= 1.0) ? 0.10 : (p <= 1.8) ? 0.15 : (p <= 2.2) ? 0.20 : 0.25;
                    formulaProfit = p - (p * cr);
                }
                var pAmt = o.customDriverProfit ? parseFloat(o.customDriverProfit) : formulaProfit;
                if(pAmt > 0) {
                    events.push({ time: o.finishedAt || o.timestamp, type: `ربح توصيل طلب`, orderId: `#${o.key.slice(-5)}`, amount: pAmt, isAdd: true });
                }

                var finalPrice = parseFloat(o.finalPriceCustomer !== undefined ? o.finalPriceCustomer : o.price || 0);
                var pMethod = (o.method || '').toLowerCase();
                if(o.isBundle && o.deliveries) {
                    var ds = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
                    if(ds.length > 0 && (!pMethod || pMethod==='wallet')) {
                        for (let d of ds) {
                            if (d.method && d.method.toLowerCase() !== 'wallet') { pMethod = d.method.toLowerCase(); break; }
                        }
                    }
                }
                
                if ((pMethod.includes('cash') || pMethod === 'كاش') && finalPrice > 0) {
                    events.push({ time: o.finishedAt || o.timestamp, type: `استلام كاش من الزبون لطلب`, orderId: `#${o.key.slice(-5)}`, amount: finalPrice, isAdd: false });
                }
            }
        });

        globalLogs.forEach(l => {
            if(l.action==='تصفير محفظة' && l.details.includes(driverPhone) && isSameMonth(l.timestamp, monthVal)) {
                var match = l.details.match(/من مبلغ ([\-\d\.]+) د\.ب/);
                if(match) {
                    var resetAmt = parseFloat(match[1]);
                    var isDuplicate = globalWalletLogs.some(wl => Math.abs(wl.timestamp - l.timestamp) < 5000 && wl.phone === driverPhone);
                    if (!isDuplicate) {
                        var adminDisp = l.adminName || l.adminPhone || 'غير معروف';
                        events.push({ time: l.timestamp, type: `تصفير المحفظة (الإداري: ${adminDisp})`, orderId: '-', amount: Math.abs(resetAmt), isAdd: resetAmt < 0 });
                    }
                }
            }
        });

        globalWalletLogs.forEach(wl => {
            if (wl.phone === driverPhone && wl.type === 'driver' && isSameMonth(wl.timestamp, monthVal)) {
                events.push({ time: wl.timestamp, type: wl.reason || 'تعديل من المحفظة', orderId: '-', amount: parseFloat(wl.amount), isAdd: wl.isAdd });
            }
        });

        events.sort((a,b) => b.time - a.time);

        if(events.length === 0) return alert("لا توجد حركات مالية مسجلة لهذا المندوب في هذا الشهر.");

        var tableRows = '';
        events.forEach(e => {
            if(e.isAdd) totalAdd += e.amount; else totalSub += e.amount;

            var addTxt = e.isAdd ? `<span style="color:#27ae60; font-weight:bold;" dir="ltr">+${e.amount.toFixed(3)}</span>` : '-';
            var subTxt = !e.isAdd ? `<span style="color:#DA291C; font-weight:bold;" dir="ltr">-${e.amount.toFixed(3)}</span>` : '-';

            tableRows += `<tr>
                <td style="font-size:11px;">${formatTimeExact(e.time)}</td>
                <td style="font-weight:bold;">${e.orderId}</td>
                <td>${e.type}</td>
                <td>${addTxt}</td>
                <td>${subTxt}</td>
            </tr>`;
        });

        var netResult = totalAdd - totalSub;
        var netColor = netResult < 0 ? '#DA291C' : '#27ae60';
        var netText = netResult < 0 ? 'الصافي عليه (مطلوب للإدارة):' : 'الصافي له (يطلبه من الإدارة):';

        contentHtml = headerHtml + `
            <table class="pdf-table">
                <thead><tr><th>التاريخ والوقت</th><th>رقم الطلب / مرجع</th><th>البيان (نوع الحركة)</th><th>إضافة لحسابه (+)</th><th>خصم من حسابه (-)</th></tr></thead>
                <tbody>${tableRows}</tbody>
            </table>
            <div class="pdf-summary" style="display:flex; justify-content:space-between; background:#f4f6f9; border: 2px solid #ccc; color:#333; margin-top:20px;">
                <span style="color:#27ae60;">مجموع الإضافات: ${totalAdd.toFixed(3)} د.ب</span>
                <span style="color:#DA291C;">مجموع الخصومات: ${totalSub.toFixed(3)} د.ب</span>
                <span style="color:${netColor}; font-weight:bold; font-size:16px;">${netText} ${Math.abs(netResult).toFixed(3)} د.ب</span>
            </div>
            </div> `;
    }

    // 3. تقرير جميع المناديب (مع تعديل عرض الآيبان)
    else if (type === 'all_drivers') {
        reportTitle = `الكشف المالي لجميع المناديب (الأرصدة الحالية)`;
        var tableRows = '';
        var totalSystemWallets = 0;

        globalDrivers.forEach(d => {
            var w = parseFloat(d.wallet || 0);
            totalSystemWallets += w;
            var wText = w < 0 ? `مطلوب للإدارة: ${Math.abs(w).toFixed(3)}` : (w > 0 ? `يطلبه من الإدارة: ${w.toFixed(3)}` : '0.000');
            var wColor = w < 0 ? '#DA291C' : (w > 0 ? '#27ae60' : '#333');
            
            // جلب رقم الحساب البنكي (الآيبان)
            var ibanText = d.ibanNumber || 'لا يوجد / غير مدرج';
            if (d.ibanDeleted) ibanText = 'محذوف من المندوب';

            tableRows += `<tr>
                <td>${d.name}</td>
                <td dir="ltr">${d.phone}</td>
                <td>${d.status === 'active' ? 'نشط ✅' : 'موقوف/جديد ❌'}</td>
                <td style="color:${wColor}; font-weight:bold;" dir="ltr">${wText}</td>
                <td dir="ltr" style="font-size:11px; word-break:break-all;">${ibanText}</td>
            </tr>`;
        });

        contentHtml = headerHtml + `
            <table class="pdf-table">
                <thead><tr><th>اسم المندوب</th><th>الهاتف</th><th>الحالة</th><th>الرصيد في التطبيق (د.ب)</th><th>الحساب البنكي (IBAN)</th></tr></thead>
                <tbody>${tableRows}</tbody>
            </table>
            </div> `;
    }

    // 4. تقرير الشكاوى
    else if (type === 'complaints') {
        reportTitle = `سجل الشكاوى والبلاغات - شهر (${monthVal})`;
        var tableRows = '';
        var count = 0;

        globalComplaints.forEach(c => {
            if (isSameMonth(c.timestamp, monthVal)) {
                count++;
                var stat = c.status === 'resolved' ? 'تم الحل' : 'جديدة';
                tableRows += `<tr>
                    <td>${getDateString(c.timestamp)}</td>
                    <td>${c.driverName || c.driverPhone}</td>
                    <td dir="ltr">${c.userPhone}</td>
                    <td>${c.complaintText}</td>
                    <td>${stat}</td>
                </tr>`;
            }
        });

        if(count === 0) return alert("لا توجد شكاوى في هذا الشهر.");

        contentHtml = headerHtml + `
            <table class="pdf-table">
                <thead><tr><th>التاريخ</th><th>على المندوب</th><th>من الزبون</th><th>تفاصيل الشكوى</th><th>الحالة</th></tr></thead>
                <tbody>${tableRows}</tbody>
            </table>
            </div> `;
    }
    
    // 5. تقرير الزبائن (المحافظ)
    else if (type === 'all_customers') {
        reportTitle = `الكشف المالي وحالة محافظ جميع الزبائن`;
        var tableRows = '';
        var totalSystemUserWallets = 0;

        globalUsers.forEach(u => {
            var w = parseFloat(u.wallet || 0);
            totalSystemUserWallets += w;
            var wColor = w > 0 ? '#27ae60' : '#333';

            tableRows += `<tr>
                <td>${u.name || 'بدون اسم'}</td>
                <td dir="ltr">${u.key}</td>
                <td>${u.status === 'active' ? 'نشط ✅' : 'موقوف ❌'}</td>
                <td style="color:${wColor}; font-weight:bold;" dir="ltr">${w.toFixed(3)} د.ب</td>
            </tr>`;
        });

        contentHtml = headerHtml + `
            <table class="pdf-table">
                <thead><tr><th>اسم الزبون</th><th>الهاتف</th><th>الحالة</th><th>الرصيد في المحفظة (د.ب)</th></tr></thead>
                <tbody>${tableRows}</tbody>
            </table>
            <div class="pdf-summary" style="margin-top:20px;">
                <span>إجمالي الأرصدة في محافظ الزبائن: <b style="color:#0be881;">${totalSystemUserWallets.toFixed(3)} د.ب</b></span>
            </div>
            </div> `;
    }

    // 6. تقرير طلبات زبون محدد (تفصيلي)
    else if (type === 'customer_orders') {
        var customerPhone = document.getElementById('report-customer-select').value;
        if (!customerPhone) return alert("الرجاء اختيار الزبون من القائمة!");
        
        var userObj = globalUsers.find(u => u.key === customerPhone);
        var uName = userObj ? (userObj.name || 'بدون اسم') : customerPhone;
        reportTitle = `سجل طلبات الزبون: ${uName} (${customerPhone})`;

        var userOrders = globalOrders.filter(o => o.user === customerPhone);
        userOrders.sort((a,b) => b.timestamp - a.timestamp); // الأحدث أولاً

        if(userOrders.length === 0) return alert("لا توجد طلبات لهذا الزبون.");

        var tableRows = '';
        var totalPaid = 0;
        
        userOrders.forEach(o => {
            var stat = (o.status==='finished'||o.status==='completed') ? 'مكتمل ✅' : (o.status.includes('cancel')||o.status==='ملغي' ? 'ملغي ❌' : 'قيد التنفيذ 🔄');
            var price = parseFloat(o.price || 0);
            if(o.status==='finished'||o.status==='completed') {
                totalPaid += price;
            }
            
            var dName = o.driverName || 'لم يحدد بعد';
            var time = formatTimeExact(o.timestamp);

            tableRows += `<tr>
                <td style="font-weight:bold;">#${o.key.slice(-5)}</td>
                <td style="color:#2980b9; font-weight:bold;">${price.toFixed(3)} د.ب</td>
                <td>${dName}</td>
                <td style="font-size:11px;">${time}</td>
                <td>${stat}</td>
            </tr>`;
        });

        contentHtml = headerHtml + `
            <table class="pdf-table">
                <thead><tr><th>رقم الطلب</th><th>المبلغ المدفوع (الأجرة)</th><th>المندوب المنفذ</th><th>التاريخ والوقت</th><th>حالة الطلب</th></tr></thead>
                <tbody>${tableRows}</tbody>
            </table>
            <div class="pdf-summary" style="margin-top:20px;">
                <span>إجمالي ما دفعه الزبون للتوصيل (للطلبات المكتملة): <b style="color:#0be881;">${totalPaid.toFixed(3)} د.ب</b></span>
                <span>إجمالي عدد الطلبات المرسلة: <b style="color:#f1c40f;">${userOrders.length}</b></span>
            </div>
            </div> `;
    }

    // 7. تقرير ملخص أرباح وطلبات جميع الزبائن
    else if (type === 'all_customers_summary') {
        reportTitle = `ملخص إحصائيات وأرباح جميع الزبائن`;
        
        var tableRows = '';
        var globalTotalOrders = 0;
        var globalTotalProfit = 0;

        globalUsers.forEach(u => {
            var userOrders = globalOrders.filter(o => o.user === u.key);
            var totalOrders = userOrders.length;
            var canceledOrders = userOrders.filter(o => o.status === 'canceled' || o.status === 'ملغي').length;
            
            var totalPaid = 0;
            var totalProfit = 0;
            var lastOrderTs = 0;

            userOrders.forEach(o => {
                if (o.timestamp > lastOrderTs) lastOrderTs = o.timestamp;
                if (o.status === 'completed' || o.status === 'finished' || o.status === 'مكتمل') {
                    var price = parseFloat(o.price || 0);
                    totalPaid += price;
                    
                    var dProfit = 0;
                    if (price > 0) {
                        let cr = (price <= 1.0) ? 0.10 : (price <= 1.8) ? 0.15 : (price <= 2.2) ? 0.20 : 0.25;
                        dProfit = price - (price * cr);
                    }
                    var actualDProfit = o.customDriverProfit ? parseFloat(o.customDriverProfit) : dProfit;
                    totalProfit += (price - actualDProfit);
                }
            });

            globalTotalOrders += totalOrders;
            globalTotalProfit += totalProfit;

            var lastOrderStr = lastOrderTs > 0 ? getDateString(lastOrderTs) : 'لا يوجد';

            tableRows += `<tr>
                <td>${u.name || 'بدون اسم'}</td>
                <td dir="ltr" style="font-weight:bold;">${totalOrders}</td>
                <td style="color:#DA291C;">${canceledOrders}</td>
                <td style="color:#2980b9;">${totalPaid.toFixed(3)}</td>
                <td style="color:#27ae60; font-weight:bold;">${totalProfit.toFixed(3)}</td>
                <td style="font-size:11px;">${lastOrderStr}</td>
            </tr>`;
        });

        contentHtml = headerHtml + `
            <table class="pdf-table">
                <thead><tr><th>اسم الزبون</th><th>إجمالي الطلبات</th><th>الطلبات الملغية</th><th>مجموع ما دفعه (د.ب)</th><th>صافي ربحنا منه (د.ب)</th><th>تاريخ آخر طلب</th></tr></thead>
                <tbody>${tableRows}</tbody>
            </table>
            <div class="pdf-summary" style="margin-top:20px;">
                <span>إجمالي الطلبات في النظام: <b style="color:#f1c40f;">${globalTotalOrders}</b></span>
                <span>إجمالي صافي الأرباح من الزبائن: <b style="color:#0be881;">${globalTotalProfit.toFixed(3)} د.ب</b></span>
            </div>
            </div> `;
    }

    var pdfElement = document.getElementById('pdf-content');
    pdfElement.innerHTML = contentHtml;
    document.getElementById('pdf-dynamic-title').innerText = reportTitle;
    document.getElementById('pdf-container').style.display = 'block';

    var opt = {
        margin:       [15, 10, 15, 10], 
        filename:     reportTitle + '.pdf',
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true, scrollY: 0 }, 
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak:    { mode: ['css', 'legacy'] } 
    };

    alert("جاري تجهيز وتنزيل ملف الـ PDF... الرجاء الانتظار قليلاً.");

    html2pdf().set(opt).from(pdfElement).save().then(() => {
        document.getElementById('pdf-container').style.display = 'none';
    });
};