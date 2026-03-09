import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp, query, onSnapshot, orderBy, updateDoc, doc, deleteDoc, getDocs, where } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyC_WIndTJZzQ0zb7F-Ug2m-8dJDs1eMBxM",
  authDomain: "pum-popup.firebaseapp.com",
  projectId: "pum-popup",
  storageBucket: "pum-popup.firebasestorage.app",
  messagingSenderId: "685749378990",
  appId: "1:685749378990:web:fd18993c5a653d353c323f"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);



const menus = [
    { name: "Kimchi Pancake\n김치전", price: 8.0 },
    { name: "Kimchi Dumplings [4 PC]\n김치만두 4개", price: 5.0 },
    { name: "Kimchi Dumplings [8 PC]\n김치만두 8개", price: 8.0 },

    { name: "Gamjatang\n감자탕", price: 15.0 },
    { name: "Kimchi Stew\n김치찌개", price: 10.0 },
    { name: "Fried Soybean Meat (with Rice)\n콩고기", price: 12.0 },
    
    { name: "Kimchi Fried Rice\n김치볶음밥", price: 12.0 },
    { name: "--- + Cheese Topping\n치즈 추가", price: 2.0 },
    
    { name: "--- + Extra Rice\n공기밥", price: 2.0 },
    { name: "[Instagram] Free 2 Dumplings\n인스타 만두 2개 ", price: 0.0 },

    { name: "Seoul Kimchi Vegan(380g)\n서울김치비건", price: 6.0 },
    { name: "Seoul Kimchi Original(380g)\n서울김치오리지널", price: 6.5 },
];

let cart = {};
let buzzerNum = "";
let currentCashReceived = 0;

// [전역 필터 상태 변수]
window.currentPastDayFilter = new Date().getDay(); // 마감된 주문 요일 (기본: 오늘)
window.currentStatsDayFilter = new Date().getDay(); // 통계 시간대 요일 (기본: 오늘)
window.allPastOrders = [];
window.globalHourlyStatsByDay = {};

// [전역 변수 추가]
window.isAlertEnabled = false;
let isInitialLoad = true; 
let wakeLock = null; // 화면 꺼짐 방지용 변수

// [알림 토글 로직]
window.toggleAlerts = async () => {
    window.isAlertEnabled = !window.isAlertEnabled;
    const btn = document.getElementById('alert-toggle-btn');

    if (btn) {
        if (window.isAlertEnabled) {
            btn.innerHTML = '<span>⚡</span> 알림 켜짐'; // 아이콘 번개로 변경
            btn.classList.remove('bg-gray-200', 'text-gray-500', 'border-gray-300');
            btn.classList.add('bg-orange-50', 'text-orange-600', 'border-orange-300', 'ring-2', 'ring-orange-200');
            
            // 알림을 켤 때 테스트로 번쩍임 1회 실행
            window.playVisualAlert();

            // [추가] 화면 꺼짐 방지 (지원하는 기기에서 화면 계속 켜두기)
            try {
                if ('wakeLock' in navigator) {
                    wakeLock = await navigator.wakeLock.request('screen');
                    console.log('화면 꺼짐 방지 활성화');
                }
            } catch (err) { console.log('Wake Lock Error:', err); }
            
        } else {
            btn.innerHTML = '<span>🔕</span> 알림 꺼짐';
            btn.classList.add('bg-gray-200', 'text-gray-500', 'border-gray-300');
            btn.classList.remove('bg-orange-50', 'text-orange-600', 'border-orange-300', 'ring-2', 'ring-orange-200');
            
            // 화면 꺼짐 방지 해제
            if (wakeLock !== null) {
                await wakeLock.release();
                wakeLock = null;
            }
        }
    }
};

// [천둥번개 화면 번쩍임 로직]
// [천둥번개 화면 번쩍임 로직]
window.playVisualAlert = () => {
    if (!window.isAlertEnabled) return;
    
    // 1. 진동 (모바일 지원 시 길게 다다닥 울림)
    if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400]);
    
    // 2. 화면 전체 번쩍임 오버레이 요소 찾기
    let overlay = document.getElementById('flash-overlay');
    if (!overlay) {
        // CSS 애니메이션 스타일 동적 주입 (색상 및 시간 5초로 변경됨)
        const style = document.createElement('style');
        style.innerHTML = `
            @keyframes thunderFlash {
                0%, 100% { background-color: transparent; }
                5%, 20%, 35%, 50%, 65%, 80%, 95% { background-color: rgba(255, 0, 0, 0.85); } /* 강렬한 빨강 */
                10%, 25%, 40%, 55%, 70%, 85% { background-color: rgba(0, 0, 255, 0.85); } /* 강렬한 파랑 */
                15%, 30%, 45%, 60%, 75%, 90% { background-color: rgba(255, 255, 0, 0.85); } /* 강렬한 노랑 */
            }
            .animate-thunder {
                animation: thunderFlash 5s ease-in-out; /* 5초 동안 실행 */
            }
        `;
        document.head.appendChild(style);
        
        // 화면을 덮는 투명한 막 생성
        overlay = document.createElement('div');
        overlay.id = 'flash-overlay';
        overlay.className = 'fixed inset-0 z-[9999] pointer-events-none'; 
        document.body.appendChild(overlay);
    }

    // 3. 애니메이션 클래스를 지웠다가 다시 추가해서 재실행
    overlay.classList.remove('animate-thunder');
    void overlay.offsetWidth; // 브라우저에 변경사항 강제 적용
    overlay.classList.add('animate-thunder');
};

// [메뉴 그리드 렌더링 - 3-3-2-2-2 정렬]
const menuGrid = document.getElementById('menu-grid');
if (menuGrid) {
    menuGrid.innerHTML = "";
    menuGrid.className = "grid grid-cols-6 gap-3";

    const pattern = [3, 3, 2, 2, 2];
    let patternIndex = 0;
    let processedInRow = 0;

    menus.forEach((item, index) => {
        let currentMax = pattern[patternIndex] || 2; 

        const btn = document.createElement('button');
        btn.className = "col-span-2 h-24 bg-white border-2 border-gray-100 rounded-2xl font-bold active:scale-95 transition-all text-[13px] leading-tight p-2 flex flex-col justify-center items-center shadow-sm hover:border-orange-300";
        
        const displayName = item.name.replace(/\n/g, '<br>');
        btn.innerHTML = `<span>${displayName}</span><span class="text-orange-500 italic mt-1 text-xs font-black">€${item.price.toFixed(2)}</span>`;
        
        btn.onclick = () => {
            if (cart[item.name]) cart[item.name].qty += 1;
            else cart[item.name] = { price: item.price, qty: 1 };
            renderCart();
        };

        menuGrid.appendChild(btn);
        processedInRow++;

        if (processedInRow === currentMax) {
            if (currentMax === 2) {
                const spacer = document.createElement('div');
                spacer.className = "col-span-2"; 
                menuGrid.appendChild(spacer);
            }
            processedInRow = 0;
            patternIndex++;
        }
    });
}

function renderCart() {
    const cartList = document.getElementById('cart-list');
    const totalSpan = document.getElementById('total-price');
    if (!cartList) return;
    let html = ""; let total = 0;
    
    for (let name in cart) {
        const item = cart[name];
        
        // [수정1: 기능 버그 해결] 이름의 줄바꿈 문자를 이스케이프(\n) 처리하여 JS 에러 방지
        const safeName = name.replace(/\n/g, '\\n').replace(/'/g, "\\'");
        
        // [수정2: UI 디자인 개선] flex 정렬과 whitespace-nowrap을 추가해 레이아웃 붕괴 방지
        html += `<div class="flex justify-between items-center text-sm bg-gray-50 p-2 rounded-lg font-bold border border-gray-100 gap-2 mb-1">
          <span class="flex-1 leading-tight">${name.replace(/\n/g, ' ')} <span class="text-orange-500 ml-1">x${item.qty}</span></span>
          <span class="whitespace-nowrap">€${(item.price * item.qty).toFixed(2)} <button onclick="removeItem('${safeName}')" class="ml-2 text-red-400 hover:text-red-600 active:scale-95 transition px-1">✕</button></span>
        </div>`;
        
        total += item.price * item.qty;
    }
    
    cartList.innerHTML = html || "<p class='text-center text-gray-300 py-6'>Empty</p>";
    totalSpan.innerText = total.toFixed(2);
}

window.removeItem = (name) => { delete cart[name]; renderCart(); };
window.pressNum = (n) => {
    if (n === 'C') buzzerNum = "";
    else if (buzzerNum.length < 3) buzzerNum += n;
    document.getElementById('buzzer-display').innerText = buzzerNum || "0";
};

window.openPaypalModal = () => { if (Object.keys(cart).length === 0 || !buzzerNum) return alert("내역 체크 & Buzzer 번호 기입!"); document.getElementById('paypal-modal').classList.remove('hidden'); };
window.closePaypalModal = () => document.getElementById('paypal-modal').classList.add('hidden');
window.openCashModal = () => {
    const total = document.getElementById('total-price').innerText;
    if (total == "0.00" || !buzzerNum) return alert("내역 체크 & Buzzer 번호 기입!");
    document.getElementById('modal-total').innerText = total;
    document.getElementById('cash-modal').classList.remove('hidden');
    clearCash();
};
window.closeCashModal = () => document.getElementById('cash-modal').classList.add('hidden');

window.addCash = (amount) => { currentCashReceived += amount; updateCashDisplay(); };
window.clearCash = () => { currentCashReceived = 0; updateCashDisplay(); };
function updateCashDisplay() {
    const total = parseFloat(document.getElementById('modal-total').innerText);
    document.getElementById('cash-input-display').innerText = currentCashReceived.toFixed(2);
    const change = currentCashReceived - total;
    document.getElementById('change-amount').innerText = change > 0 ? change.toFixed(2) : "0.00";
}

// [추가/수정] 주문 제출 및 고유 ID 생성
window.submitOrder = async (payMethod) => {
    try {
        const now = new Date();
        const dateKey = now.toISOString().split('T')[0];
        const dayOfWeek = now.getDay();
        
        // 당일 주문 건수 조회하여 순번 생성
        const q = query(collection(db, "orders"), where("dateKey", "==", dateKey));
        const querySnapshot = await getDocs(q);
        const dailyOrderNumber = String(querySnapshot.size + 1).padStart(4, '0');
        
        // 고유 ID 생성 (예: 53-THU-0001)
        const dayInitials = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
        const dayInitial = dayInitials[dayOfWeek];
        const uniqueId = `#${buzzerNum}-${dayInitial}-${dailyOrderNumber}`;

        const total = Object.values(cart).reduce((sum, i) => sum + (i.price * i.qty), 0);
        
        await addDoc(collection(db, "orders"), {
            items: Object.entries(cart).map(([name, obj]) => ({ name, price: obj.price, qty: obj.qty })),
            buzzerNumber: buzzerNum,
            uniqueId: uniqueId,
            totalAmount: total,
            payMethod,
            timestamp: serverTimestamp(),
            fullTime: now.toLocaleTimeString('en-GB'),
            dayOfWeek: dayOfWeek,
            hour: now.getHours(),
            dateKey: dateKey,
            status: "active"
        });
        alert(`Order Success [${uniqueId}]`);
        cart = {}; buzzerNum = ""; renderCart();
        closePaypalModal(); closeCashModal();
        document.getElementById('buzzer-display').innerText = "0";
    } catch (e) { console.error(e); }
};

window.completeOrder = async (id) => { await updateDoc(doc(db, "orders", id), { status: "completed" }); };

// [추가] 개별 주문 삭제 기능
window.deleteOrder = async (id) => {
    if (confirm("이 주문을 완전히 삭제하시겠습니까? (복구 불가)")) {
        try {
            await deleteDoc(doc(db, "orders", id));
        } catch (e) {
            console.error(e);
            alert("삭제에 실패했습니다.");
        }
    }
};

// [추가] 마감된 주문 요일 필터 관련 함수
window.setPastDayFilter = (day) => {
    window.currentPastDayFilter = day;
    renderPastDayFilters();
    renderPastOrders();
};

window.renderPastDayFilters = () => {
    const container = document.getElementById('past-day-filters');
    if (!container) return;
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const order = [1, 2, 3, 4, 5, 6, 0]; // Mon to Sun order
    
    container.innerHTML = order.map(dayIdx => `
        <button onclick="setPastDayFilter(${dayIdx})" 
            class="px-4 py-1 text-xs font-bold rounded-full transition-colors ${window.currentPastDayFilter === dayIdx ? 'bg-gray-800 text-white' : 'bg-gray-200 text-gray-500 hover:bg-gray-300'}">
            ${days[dayIdx]}
        </button>
    `).join('');
};

window.renderPastOrders = () => {
    const pastList = document.getElementById('past-list');
    if (!pastList) return;
    const filtered = window.allPastOrders.filter(o => o.dayOfWeek === window.currentPastDayFilter);
    pastList.innerHTML = filtered.length ? filtered.map(o => o.html).join('') : '<p class="text-sm text-gray-400 py-4 text-center">해당 요일의 주문이 없습니다.</p>';
};

// [추가] 통계 시간대 요일 필터 관련 함수
window.setStatsDayFilter = (day) => {
    window.currentStatsDayFilter = day;
    renderStatsDayFilters();
    renderHourlyChart();
};

window.renderStatsDayFilters = () => {
    const container = document.getElementById('stats-day-filters');
    if (!container) return;
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const order = [1, 2, 3, 4, 5, 6, 0];
    
    container.innerHTML = order.map(dayIdx => `
        <button onclick="setStatsDayFilter(${dayIdx})" 
            class="px-3 py-1 text-xs font-bold rounded-full transition-colors ${window.currentStatsDayFilter === dayIdx ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-500 hover:bg-gray-300'}">
            ${days[dayIdx]}
        </button>
    `).join('');
};

// [모니터링 & 통계]
const activeList = document.getElementById('active-list');
const statsTarget = document.getElementById('grand-total');

if (activeList || statsTarget) {
    onSnapshot(query(collection(db, "orders"), orderBy("timestamp", "desc")), (snapshot) => {
        let activeHtml = ""; 
        window.allPastOrders = []; 
        let grandTotal = 0; let paypalTotal = 0; let cashTotal = 0;
        let dayStats = Array(7).fill(0); 
        window.globalHourlyStatsByDay = Array.from({length: 7}, () => Array(24).fill(0));
        let menuStats = {}; let salesByDate = {};

        // [추가/수정됨: 새주문 감지 및 화면 번쩍임 실행]
        let hasNewOrder = false;
        snapshot.docChanges().forEach((change) => {
            if (change.type === "added" && !isInitialLoad) {
                if (change.doc.data().status === "active") hasNewOrder = true;
            }
        });
        
        if (hasNewOrder) window.playVisualAlert();

        snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            const id = docSnap.id;
            const date = d.timestamp ? d.timestamp.toDate() : new Date();
            const day = d.dayOfWeek !== undefined ? d.dayOfWeek : date.getDay();
            const hr = d.hour !== undefined ? d.hour : date.getHours();
            const payColorClass = d.payMethod === "Cash" ? "text-green-600" : "text-blue-600";
            
            // [수정된 부분] ID를 쪼개서 색상을 다르게 적용하는 HTML 생성
            let displayIdHtml = "";
            if (d.uniqueId && d.uniqueId.includes('-')) {
                // '-'를 기준으로 앞(Buzzer)과 뒤(요일 및 순번)를 분리
                const firstHyphenIdx = d.uniqueId.indexOf('-');
                const buzzerPart = d.uniqueId.substring(0, firstHyphenIdx); // 예: #89
                const restPart = d.uniqueId.substring(firstHyphenIdx);       // 예: -MON-0007
                
                // Buzzer는 주황색, 나머지는 검은색(gray-800)으로 처리
                displayIdHtml = `<span class="text-orange-600">${buzzerPart}</span><span class="text-gray-800">${restPart}</span>`;
            } else {
                // 구버전 데이터 호환 (uniqueId가 없거나 '-'가 없는 경우)
                const fallbackId = d.uniqueId ? d.uniqueId : `#${d.buzzerNumber}`;
                displayIdHtml = `<span class="text-orange-600">${fallbackId}</span>`;
            }

            grandTotal += d.totalAmount;
            if (d.payMethod === "Paypal") paypalTotal += d.totalAmount;
            else if (d.payMethod === "Cash") cashTotal += d.totalAmount;
            
            dayStats[day] += d.totalAmount;
            window.globalHourlyStatsByDay[day][hr] += d.totalAmount;
            
            d.items.forEach(i => { menuStats[i.name] = (menuStats[i.name] || 0) + i.qty; });

            // [수정된 부분] displayId 대신 displayIdHtml을 넣고, 겉을 감싸던 text-orange-600 클래스는 제거
            const orderCard = `
                <div class="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 mb-4 relative">
                  <button onclick="deleteOrder('${id}')" class="absolute top-4 right-4 bg-red-50 text-red-400 px-3 py-1 rounded-lg text-xs font-bold hover:bg-red-100 transition">삭제</button>
                  <div class="flex flex-col mb-4 pr-16">
                    <span class="text-2xl font-black italic tracking-tighter">${displayIdHtml}</span>
                    <span class="text-[10px] font-black uppercase ${payColorClass} mt-1">${d.payMethod} | ${d.fullTime || ''}</span>
                  </div>
                  <div class="text-sm space-y-2 mb-4">
                    ${d.items.map(i => `<div class="flex justify-between items-center border-b border-gray-50 pb-1"><span>• ${i.name.replace(/\n/g, ' ')} <span class="text-orange-500 font-bold ml-1">x${i.qty}</span></span><span class="text-xs text-gray-400">€${(i.price * i.qty).toFixed(2)}</span></div>`).join('')}
                  </div>
                  <div class="flex justify-between items-center mb-4 pt-1 border-t border-dashed font-black">
                    <span class="text-gray-400 text-xs">TOTAL</span><span class="text-xl">€${d.totalAmount.toFixed(2)}</span>
                  </div>
                  ${d.status === 'active' ? `<button onclick="completeOrder('${id}')" class="w-full bg-green-500 text-white py-4 rounded-xl font-black text-xl shadow-lg mt-2">DONE</button>` : `<div class="text-center font-bold text-green-500 py-2 bg-green-50 rounded-lg text-xs mt-2">✓ COMPLETED</div>`}
                </div>`;
            
            if (d.status === "active") {
                activeHtml += orderCard; 
            } else {
                window.allPastOrders.push({ html: orderCard, dayOfWeek: day });
            }
// ... (이하 기존 코드 유지)

            if (!salesByDate[d.dateKey]) salesByDate[d.dateKey] = { total: 0, items: {} };
            salesByDate[d.dateKey].total += d.totalAmount;
            d.items.forEach(i => {
                if (!salesByDate[d.dateKey].items[i.name]) salesByDate[d.dateKey].items[i.name] = { qty: 0, sum: 0 };
                salesByDate[d.dateKey].items[i.name].qty += i.qty;
                salesByDate[d.dateKey].items[i.name].sum += (i.price * i.qty);
            });
        });

        if (activeList) { 
            activeList.innerHTML = activeHtml; 
            renderPastDayFilters();
            renderPastOrders(); 
        }
        if (statsTarget) {
            statsTarget.innerText = grandTotal.toFixed(2);
            document.getElementById('paypal-total').innerText = paypalTotal.toFixed(2);
            document.getElementById('cash-total').innerText = cashTotal.toFixed(2);
            renderCharts(dayStats);
            renderStatsDayFilters();
            renderHourlyChart();
            renderMenuStats(menuStats);
            renderSalesTable(salesByDate);
        }
        
        isInitialLoad = false; // 최초 로딩이 끝났음을 표시
    });
}

// [수정] 통계 그래프 분리 및 요일 연동
window.renderHourlyChart = () => {
    const hourChart = document.getElementById('hour-chart');
    if (!hourChart) return;
    
    const hourData = window.globalHourlyStatsByDay[window.currentStatsDayFilter] || Array(24).fill(0);
    const startHour = 10; const endHour = 23;
    let focusedHourData = []; let focusedLabels = [];
    for (let h = startHour; h <= endHour; h++) { focusedHourData.push(hourData[h] || 0); focusedLabels.push(`${h}h`); }
    const maxHour = Math.max(...focusedHourData) || 1;

    hourChart.className = "flex items-end justify-between gap-1 h-48 border-b-2 border-l-2 border-gray-100 p-2 w-full mt-2";
    hourChart.innerHTML = focusedHourData.map((val, i) => `
        <div class="flex-1 flex flex-col justify-end items-center h-full group relative chart-bar-unit cursor-pointer">
            <div class="bg-blue-500 w-full rounded-t-sm transition-all duration-700 ease-out" style="height: ${(val/maxHour)*100}%"></div>
            <span class="text-[8px] mt-2 text-gray-400 font-medium text-center">${focusedLabels[i]}</span>
            ${val > 0 ? `<div class="chart-tooltip absolute -top-8 hidden group-hover:block bg-gray-800 text-white text-[10px] px-2 py-1 rounded-md z-10 whitespace-nowrap">€${val.toFixed(0)}</div>` : ''}
        </div>`).join('');
        
    hourChart.querySelectorAll('.chart-bar-unit').forEach(el => {
        el.addEventListener('click', (e) => {
            document.querySelectorAll('.chart-tooltip').forEach(t => t.classList.add('hidden'));
            const tooltip = el.querySelector('.chart-tooltip');
            if (tooltip) tooltip.classList.remove('hidden');
            e.stopPropagation();
        });
    });
};

function renderCharts(dayData) {
    const daysLabel = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const reorderedDayData = [dayData[1], dayData[2], dayData[3], dayData[4], dayData[5], dayData[6], dayData[0]];
    const maxDay = Math.max(...reorderedDayData) || 1;

    const dayChart = document.getElementById('day-chart');
    if (dayChart) {
        dayChart.className = "flex items-end justify-between gap-2 h-48 border-b-2 border-l-2 border-gray-100 p-2 w-full";
        dayChart.innerHTML = reorderedDayData.map((val, i) => `
            <div class="flex-1 flex flex-col justify-end items-center h-full group relative chart-bar-unit cursor-pointer">
                <div class="bg-orange-400 w-full rounded-t-md transition-all duration-700 ease-out" style="height: ${(val/maxDay)*100}%"></div>
                <span class="text-[10px] mt-2 font-bold text-gray-500 text-center">${daysLabel[i]}</span>
                ${val > 0 ? `<div class="chart-tooltip absolute -top-8 hidden group-hover:block bg-gray-800 text-white text-[10px] px-2 py-1 rounded-md z-10 whitespace-nowrap">€${val.toFixed(0)}</div>` : ''}
            </div>`).join('');
            
        dayChart.querySelectorAll('.chart-bar-unit').forEach(el => {
            el.addEventListener('click', (e) => {
                document.querySelectorAll('.chart-tooltip').forEach(t => t.classList.add('hidden'));
                const tooltip = el.querySelector('.chart-tooltip');
                if (tooltip) tooltip.classList.remove('hidden');
                e.stopPropagation();
            });
        });
    }
}
document.addEventListener('click', () => { document.querySelectorAll('.chart-tooltip').forEach(t => t.classList.add('hidden')); });

function renderMenuStats(stats) {
    const el = document.getElementById('menu-stats'); if (!el) return;
    el.innerHTML = Object.entries(stats).sort((a,b)=>b[1]-a[1]).map(([name, qty]) => `
      <div class="bg-white p-4 rounded-2xl flex justify-between shadow-sm border border-gray-50 text-xs font-bold">
        <span>${name.replace(/\n/g, ' ')}</span><span class="text-orange-500">x${qty}</span>
      </div>`).join('');
}

function renderSalesTable(data) {
    const container = document.getElementById('sales-stats-container'); if (!container) return;
    container.innerHTML = Object.keys(data).sort().reverse().map(date => `
        <div class="bg-white rounded-2xl overflow-hidden border border-gray-100 mb-4 shadow-sm">
          <div class="bg-gray-800 text-white p-3 flex justify-between font-bold text-sm"><span>${date}</span><span>Total: €${data[date].total.toFixed(2)}</span></div>
          <table class="w-full text-xs text-left">
            ${Object.entries(data[date].items).map(([name, obj]) => `
              <tr class="border-b last:border-0"><td class="p-2">${name.replace(/\n/g, ' ')}</td><td class="p-2 font-bold text-orange-600 text-center">x${obj.qty}</td><td class="p-2 text-right">€${obj.sum.toFixed(2)}</td></tr>`).join('')}
          </table>
        </div>`).join('');
}

// [iOS PWA 화면 전환 시 사파리 UI 튀어나옴 방지]
document.addEventListener('click', function(event) {
    // 클릭된 요소가 <a> 태그(링크)인지 확인
    const target = event.target.closest('a');
    
    if (target && target.href) {
        // 같은 도메인(내부 페이지)으로 이동하는 경우에만 작동
        if (target.origin === window.location.origin) {
            event.preventDefault(); // 기본 링크 이동 동작(사파리 UI 호출)을 막음
            window.location.href = target.href; // 자바스크립트로 조용히 페이지 전환
        }
    }
});