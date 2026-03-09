import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp, query, onSnapshot, orderBy, updateDoc, doc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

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

// [메뉴 그리드 렌더링 - 줄바꿈 반영]
// [메뉴 그리드 렌더링 - 3-3-2-2-2 정렬 (크기 동일, 앞 정렬)]
const menuGrid = document.getElementById('menu-grid');
if (menuGrid) {
    menuGrid.innerHTML = "";
    // 전체 6컬럼 그리드 (버튼 1개당 2컬럼 차지 = 1행에 최대 3개)
    menuGrid.className = "grid grid-cols-6 gap-3";

    // 3-3-2-2-2 패턴 정의 (숫자는 한 행에 들어갈 버튼 개수)
    const pattern = [3, 3, 2, 2, 2];
    let patternIndex = 0;
    let processedInRow = 0;

    menus.forEach((item, index) => {
        // 현재 행에 배치해야 할 개수 확인
        let currentMax = pattern[patternIndex] || 2; // 패턴이 끝나면 기본 2개씩

        const btn = document.createElement('button');
        // 모든 버튼은 6칸 중 2칸을 차지 (동일 크기)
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

        // 현재 행의 개수를 다 채웠을 경우
        if (processedInRow === currentMax) {
            // 2개 행인 경우 남은 2칸을 명시적으로 비워줌 (다음 버튼이 올라오지 못하게)
            if (currentMax === 2) {
                const spacer = document.createElement('div');
                spacer.className = "col-span-2"; // 빈 공간 2칸 차지
                menuGrid.appendChild(spacer);
            }
            
            // 다음 행으로 넘어가기 위한 설정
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
        html += `<div class="flex justify-between text-sm bg-gray-50 p-2 rounded-lg font-bold border border-gray-100">
          <span>${name.replace(/\n/g, ' ')} <span class="text-orange-500">x${item.qty}</span></span>
          <span>€${(item.price * item.qty).toFixed(2)} <button onclick="removeItem('${name}')" class="ml-2 text-red-300">✕</button></span>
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

window.submitOrder = async (payMethod) => {
    try {
        const now = new Date();
        const total = Object.values(cart).reduce((sum, i) => sum + (i.price * i.qty), 0);
        await addDoc(collection(db, "orders"), {
            items: Object.entries(cart).map(([name, obj]) => ({ name, price: obj.price, qty: obj.qty })),
            buzzerNumber: buzzerNum,
            totalAmount: total,
            payMethod,
            timestamp: serverTimestamp(),
            fullTime: now.toLocaleTimeString('en-GB'),
            dayOfWeek: now.getDay(),
            hour: now.getHours(),
            dateKey: now.toISOString().split('T')[0],
            status: "active"
        });
        alert(`Order Success [#${buzzerNum}]`);
        cart = {}; buzzerNum = ""; renderCart();
        closePaypalModal(); closeCashModal();
        document.getElementById('buzzer-display').innerText = "0";
    } catch (e) { console.error(e); }
};

// [모니터링 & 통계]
const activeList = document.getElementById('active-list');
const statsTarget = document.getElementById('grand-total');

if (activeList || statsTarget) {
    onSnapshot(query(collection(db, "orders"), orderBy("timestamp", "desc")), (snapshot) => {
        let activeHtml = ""; let pastHtml = "";
        let grandTotal = 0; let paypalTotal = 0; let cashTotal = 0;
        let dayStats = Array(7).fill(0); let hourStats = Array(24).fill(0);
        let menuStats = {}; let salesByDate = {};

        snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            const id = docSnap.id;
            const date = d.timestamp ? d.timestamp.toDate() : new Date();
            const day = d.dayOfWeek !== undefined ? d.dayOfWeek : date.getDay();
            const hr = d.hour !== undefined ? d.hour : date.getHours();
            const payColorClass = d.payMethod === "Cash" ? "text-green-600" : "text-blue-600";

            grandTotal += d.totalAmount;
            if (d.payMethod === "Paypal") paypalTotal += d.totalAmount;
            else if (d.payMethod === "Cash") cashTotal += d.totalAmount;
            dayStats[day] += d.totalAmount;
            hourStats[hr] += d.totalAmount;
            d.items.forEach(i => { menuStats[i.name] = (menuStats[i.name] || 0) + i.qty; });

            const orderCard = `
                <div class="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 mb-4">
                  <div class="flex justify-between items-center mb-3">
                    <span class="text-3xl font-black text-orange-600 italic">#${d.buzzerNumber}</span>
                    <span class="text-[10px] font-black uppercase ${payColorClass}">${d.payMethod} | ${d.fullTime || ''}</span>
                  </div>
                  <div class="text-sm space-y-2 mb-4">
                    ${d.items.map(i => `<div class="flex justify-between items-center border-b border-gray-50 pb-1"><span>• ${i.name.replace(/\n/g, ' ')} <span class="text-orange-500 font-bold ml-1">x${i.qty}</span></span><span class="text-xs text-gray-400">€${(i.price * i.qty).toFixed(2)}</span></div>`).join('')}
                  </div>
                  <div class="flex justify-between items-center mb-4 pt-1 border-t border-dashed font-black">
                    <span class="text-gray-400 text-xs">TOTAL</span><span class="text-xl">€${d.totalAmount.toFixed(2)}</span>
                  </div>
                  ${d.status === 'active' ? `<button onclick="completeOrder('${id}')" class="w-full bg-green-500 text-white py-4 rounded-xl font-black text-xl shadow-lg">DONE</button>` : `<div class="text-center font-bold text-green-500 py-2 bg-green-50 rounded-lg text-xs">✓ COMPLETED</div>`}
                </div>`;
            if (d.status === "active") activeHtml += orderCard; else pastHtml += orderCard;

            if (!salesByDate[d.dateKey]) salesByDate[d.dateKey] = { total: 0, items: {} };
            salesByDate[d.dateKey].total += d.totalAmount;
            d.items.forEach(i => {
                if (!salesByDate[d.dateKey].items[i.name]) salesByDate[d.dateKey].items[i.name] = { qty: 0, sum: 0 };
                salesByDate[d.dateKey].items[i.name].qty += i.qty;
                salesByDate[d.dateKey].items[i.name].sum += (i.price * i.qty);
            });
        });

        if (activeList) { activeList.innerHTML = activeHtml; document.getElementById('past-list').innerHTML = pastHtml; }
        if (statsTarget) {
            statsTarget.innerText = grandTotal.toFixed(2);
            document.getElementById('paypal-total').innerText = paypalTotal.toFixed(2);
            document.getElementById('cash-total').innerText = cashTotal.toFixed(2);
            renderCharts(dayStats, hourStats);
            renderMenuStats(menuStats);
            renderSalesTable(salesByDate);
        }
    });
}

window.completeOrder = async (id) => { await updateDoc(doc(db, "orders", id), { status: "completed" }); };

// [통계 그래프 - 터치 지원 추가]
function renderCharts(dayData, hourData) {
    const daysLabel = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const reorderedDayData = [dayData[1], dayData[2], dayData[3], dayData[4], dayData[5], dayData[6], dayData[0]];
    const maxDay = Math.max(...reorderedDayData) || 1;

    const setupTooltip = (el) => {
        el.addEventListener('click', (e) => {
            document.querySelectorAll('.chart-tooltip').forEach(t => t.classList.add('hidden'));
            const tooltip = el.querySelector('.chart-tooltip');
            if (tooltip) tooltip.classList.remove('hidden');
            e.stopPropagation();
        });
    };

    const dayChart = document.getElementById('day-chart');
    if (dayChart) {
        dayChart.className = "flex items-end justify-between gap-2 h-48 border-b-2 border-l-2 border-gray-100 p-2 w-full";
        dayChart.innerHTML = reorderedDayData.map((val, i) => `
            <div class="flex-1 flex flex-col justify-end items-center h-full group relative chart-bar-unit">
                <div class="bg-orange-400 w-full rounded-t-md transition-all duration-700 ease-out" style="height: ${(val/maxDay)*100}%"></div>
                <span class="text-[10px] mt-2 font-bold text-gray-500 text-center">${daysLabel[i]}</span>
                ${val > 0 ? `<div class="chart-tooltip absolute -top-8 hidden group-hover:block bg-gray-800 text-white text-[10px] px-2 py-1 rounded-md z-10 whitespace-nowrap">€${val.toFixed(0)}</div>` : ''}
            </div>`).join('');
        dayChart.querySelectorAll('.chart-bar-unit').forEach(setupTooltip);
    }

    const startHour = 10; const endHour = 23;
    let focusedHourData = []; let focusedLabels = [];
    for (let h = startHour; h <= endHour; h++) { focusedHourData.push(hourData[h] || 0); focusedLabels.push(`${h}h`); }
    const maxHour = Math.max(...focusedHourData) || 1;

    const hourChart = document.getElementById('hour-chart');
    if (hourChart) {
        hourChart.className = "flex items-end justify-between gap-1 h-48 border-b-2 border-l-2 border-gray-100 p-2 w-full";
        hourChart.innerHTML = focusedHourData.map((val, i) => `
            <div class="flex-1 flex flex-col justify-end items-center h-full group relative chart-bar-unit">
                <div class="bg-blue-500 w-full rounded-t-sm transition-all duration-700 ease-out" style="height: ${(val/maxHour)*100}%"></div>
                <span class="text-[8px] mt-2 text-gray-400 font-medium text-center">${focusedLabels[i]}</span>
                ${val > 0 ? `<div class="chart-tooltip absolute -top-8 hidden group-hover:block bg-gray-800 text-white text-[10px] px-2 py-1 rounded-md z-10 whitespace-nowrap">€${val.toFixed(0)}</div>` : ''}
            </div>`).join('');
        hourChart.querySelectorAll('.chart-bar-unit').forEach(setupTooltip);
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