let members = [];
let expenses = [];

function formatWon(amount) {
    return Math.round(amount).toLocaleString('ko-KR') + '원';
}

// 참여자 UI 갱신
function renderMembers() {
    const memberList = document.getElementById('memberList');
    const emptyMsg = document.getElementById('memberEmptyMsg');
    const payerSelect = document.getElementById('payerSelect');
    const consumerBox = document.getElementById('consumerCheckboxes');

    memberList.innerHTML = '';
    emptyMsg.style.display = members.length === 0 ? 'block' : 'none';

    members.forEach((name, idx) => {
        const chip = document.createElement('span');
        chip.className = 'member-chip';
        chip.innerHTML = `
      <span>${name}</span>
      <button type="button" class="btn-close" style="font-size: 0.65rem;" aria-label="삭제" onclick="removeMember(${idx})"></button>
    `;
        memberList.appendChild(chip);
    });

    // 결제자 드롭다운 갱신
    if (members.length === 0) {
        payerSelect.innerHTML = '<option value="">참여자를 먼저 등록하세요</option>';
        consumerBox.innerHTML = '<span class="text-muted small">참여자를 등록하면 선택할 수 있습니다.</span>';
    } else {
        const prevPayer = payerSelect.value;
        payerSelect.innerHTML = members.map(m => `<option value="${m}">${m}</option>`).join('');
        if (members.includes(prevPayer)) {
            payerSelect.value = prevPayer;
        }

        consumerBox.innerHTML = members.map((m, idx) => `
      <div class="form-check">
        <input class="form-check-input consumer-chk" type="checkbox" value="${m}" id="chk_${idx}" checked>
        <label class="form-check-label fw-medium" for="chk_${idx}">${m}</label>
      </div>
    `).join('');
    }
}

// 참여자 삭제
function removeMember(idx) {
    const removedName = members[idx];
    members.splice(idx, 1);
    // 삭제된 인원이 포함된 결제 내역 정리
    expenses = expenses
        .filter(exp => exp.payer !== removedName)
        .map(exp => ({
            ...exp,
            consumers: exp.consumers.filter(c => c !== removedName)
        }))
        .filter(exp => exp.consumers.length > 0);

    renderMembers();
    renderAll();
}

// 결제 내역 리스트 갱신
function renderExpenses() {
    const listEl = document.getElementById('expenseList');
    const countEl = document.getElementById('expenseCount');
    const badgeEl = document.getElementById('totalExpenseBadge');

    const total = expenses.reduce((sum, item) => sum + item.amount, 0);
    countEl.textContent = expenses.length;
    badgeEl.textContent = '총 ' + formatWon(total);

    if (expenses.length === 0) {
        listEl.innerHTML = '<div class="text-center text-muted small py-4">아직 등록된 결제 내역이 없습니다.</div>';
        return;
    }

    listEl.innerHTML = expenses.map((exp, idx) => {
        const perPerson = exp.amount / exp.consumers.length;
        const isAll = exp.consumers.length === members.length;
        const consumerLabel = isAll
            ? `전원 참여 (${exp.consumers.length}명)`
            : `부분 참여: ${exp.consumers.join(', ')} (${exp.consumers.length}명)`;

        return `
      <div class="list-group-item px-0 py-3 d-flex justify-content-between align-items-start">
        <div>
          <div class="fw-bold text-dark">${exp.title} <span class="badge bg-light text-dark border ms-1">${exp.payer} 결제</span></div>
          <div class="small text-secondary mt-1">${consumerLabel} · 1인당 ${formatWon(perPerson)}</div>
        </div>
        <div class="d-flex align-items-center gap-2">
          <span class="fw-bold text-success">${formatWon(exp.amount)}</span>
          <button type="button" class="btn btn-sm btn-outline-danger border-0" onclick="removeExpense(${idx})" title="삭제">
            <i class="bi bi-trash"></i>
          </button>
        </div>
      </div>
    `;
    }).join('');
}

function removeExpense(idx) {
    expenses.splice(idx, 1);
    renderAll();
}

// 최소 송금 알고리즘 및 정산 결과 계산
function calculateSettlement() {
    const total = expenses.reduce((sum, item) => sum + item.amount, 0);
    document.getElementById('summaryTotal').textContent = formatWon(total);
    document.getElementById('summarySub').textContent = `참여 인원 ${members.length}명 · 결제 항목 ${expenses.length}건`;

    const paidMap = {};
    const owedMap = {};
    members.forEach(m => {
        paidMap[m] = 0;
        owedMap[m] = 0;
    });

    expenses.forEach(exp => {
        paidMap[exp.payer] += exp.amount;
        const share = exp.amount / exp.consumers.length;
        exp.consumers.forEach(c => {
            owedMap[c] += share;
        });
    });

    // 개인별 차액 테이블 갱신
    const tbody = document.getElementById('balanceTableBody');
    if (members.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted small py-3">데이터가 없습니다.</td></tr>';
    } else {
        tbody.innerHTML = members.map(m => {
            const diff = Math.round(paidMap[m] - owedMap[m]);
            let diffHtml = '<span class="text-secondary">0원</span>';
            if (diff > 0) diffHtml = `<span class="text-primary fw-bold">+${formatWon(diff)} (받음)</span>`;
            if (diff < 0) diffHtml = `<span class="text-danger fw-bold">-${formatWon(Math.abs(diff))} (보냄)</span>`;

            return `
        <tr>
          <td class="fw-semibold">${m}</td>
          <td class="text-end">${formatWon(paidMap[m])}</td>
          <td class="text-end">${formatWon(owedMap[m])}</td>
          <td class="text-end">${diffHtml}</td>
        </tr>
      `;
        }).join('');
    }

    // 최소 송금 매칭 (Greedy 방식)
    const debtors = [];
    const creditors = [];

    members.forEach(m => {
        const net = Math.round(paidMap[m] - owedMap[m]);
        if (net < -1) debtors.push({ name: m, amount: -net });
        else if (net > 1) creditors.push({ name: m, amount: net });
    });

    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    const transfers = [];
    let i = 0, j = 0;

    while (i < debtors.length && j < creditors.length) {
        const d = debtors[i];
        const c = creditors[j];
        const sendAmount = Math.min(d.amount, c.amount);

        if (sendAmount > 0) {
            transfers.push({
                from: d.name,
                to: c.name,
                amount: sendAmount
            });
        }

        d.amount -= sendAmount;
        c.amount -= sendAmount;

        if (d.amount <= 1) i++;
        if (c.amount <= 1) j++;
    }

    // 송금 결과 UI 출력
    const transferList = document.getElementById('transferList');
    document.getElementById('transferCountBadge').textContent = `송금 ${transfers.length}건`;

    if (transfers.length === 0) {
        transferList.innerHTML = `
      <div class="alert alert-light border text-center text-muted small mb-0">
        ${expenses.length === 0 ? '결제 내역을 추가하면 가장 적은 송금 횟수로 정리해 드립니다.' : '정산할 차액이 없습니다! 모두 딱 떨어집니다.'}
      </div>
    `;
    } else {
        transferList.innerHTML = transfers.map(t => `
      <div class="transfer-card d-flex justify-content-between align-items-center">
        <div>
          <span class="fw-bold text-danger">${t.from}</span>
          <i class="bi bi-arrow-right mx-2 text-secondary"></i>
          <span class="fw-bold text-primary">${t.to}</span>
        </div>
        <span class="fs-6 fw-bold text-dark">${formatWon(t.amount)}</span>
      </div>
    `).join('');
    }

    // 카톡 공유용 영수증 텍스트 생성
    updateReceiptText(total, transfers);
}

function updateReceiptText(total, transfers) {
    const receiptEl = document.getElementById('receiptPreview');
    if (expenses.length === 0) {
        receiptEl.textContent = '정산 내역을 입력하면 공유용 영수증이 생성됩니다.';
        return;
    }

    let text = `[ZeroSplit 정산 영수증]\n`;
    text += `총 사용 금액: ${formatWon(total)} (${members.length}명)\n`;
    text += `------------------------\n`;
    text += `■ 결제 내역\n`;
    expenses.forEach(exp => {
        const partNote = exp.consumers.length === members.length ? '전원' : exp.consumers.join(',');
        text += `• ${exp.title}: ${formatWon(exp.amount)} (${exp.payer} 결제 / ${partNote})\n`;
    });
    text += `------------------------\n`;
    text += `■ 최소 송금 안내 (총 ${transfers.length}건)\n`;
    if (transfers.length === 0) {
        text += `• 주고받을 금액이 없습니다.\n`;
    } else {
        transfers.forEach(t => {
            text += `• ${t.from} → ${t.to} : ${formatWon(t.amount)}\n`;
        });
    }
    receiptEl.textContent = text;
}

function renderAll() {
    renderExpenses();
    calculateSettlement();
}

// 이벤트 바인딩
document.getElementById('memberForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = document.getElementById('memberNameInput');
    const name = input.value.trim();
    if (!name) return;
    if (members.includes(name)) {
        alert('이미 등록된 이름입니다.');
        return;
    }
    members.push(name);
    input.value = '';
    renderMembers();
    renderAll();
});

document.getElementById('selectAllConsumersBtn').addEventListener('click', () => {
    document.querySelectorAll('.consumer-chk').forEach(chk => chk.checked = true);
});

document.getElementById('expenseForm').addEventListener('submit', e => {
    e.preventDefault();
    if (members.length < 2) {
        alert('참여자를 먼저 2명 이상 등록해 주세요.');
        return;
    }
    const title = document.getElementById('expenseTitle').value.trim();
    const amount = parseFloat(document.getElementById('expenseAmount').value);
    const payer = document.getElementById('payerSelect').value;
    const consumers = Array.from(document.querySelectorAll('.consumer-chk:checked')).map(c => c.value);

    if (consumers.length === 0) {
        alert('함께 쓴 사람을 최소 1명 이상 선택해 주세요.');
        return;
    }

    expenses.push({ title, amount, payer, consumers });
    document.getElementById('expenseTitle').value = '';
    document.getElementById('expenseAmount').value = '';
    renderAll();
});

// 발표 시연용 샘플 데이터 채우기
document.getElementById('demoBtn').addEventListener('click', () => {
    members = ['철수', '영희', '민수', '지수'];
    expenses = [
        {
            title: '1박 2일 펜션 숙소비',
            amount: 160000,
            payer: '철수',
            consumers: ['철수', '영희', '민수', '지수']
        },
        {
            title: '저녁 바베큐 & 주류 (지수 제외)',
            amount: 90000,
            payer: '영희',
            consumers: ['철수', '영희', '민수']
        },
        {
            title: '역 이동 택시비',
            amount: 20000,
            payer: '민수',
            consumers: ['철수', '영희', '민수', '지수']
        }
    ];
    renderMembers();
    renderAll();
});

// 전체 초기화
document.getElementById('resetAllBtn').addEventListener('click', () => {
    members = [];
    expenses = [];
    renderMembers();
    renderAll();
});

// 카톡 공유 텍스트 복사
document.getElementById('copyReceiptBtn').addEventListener('click', () => {
    const text = document.getElementById('receiptPreview').textContent;
    navigator.clipboard.writeText(text).then(() => {
        const toastEl = document.getElementById('copyToast');
        const toast = new bootstrap.Toast(toastEl);
        toast.show();
    });
});

// 초기 렌더링
renderMembers();
renderAll();