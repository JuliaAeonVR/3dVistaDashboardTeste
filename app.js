// Use global mockPage1 and mockPage2

let appData = {
    page1: typeof mockPage1 !== 'undefined' ? mockPage1 : [],
    page2: typeof mockPage2 !== 'undefined' ? mockPage2 : [],
    dataSource: 'mock' // 'mock' | 'sheets'
};

// Global Chart Instances
let trainingsChartInstance = null;
let performanceChartInstance = null;
let perfectChartInstance = null;
let questionsBarChartInstance = null;

// Helper: CSV Parser
function parseCSV(csvText) {
    const lines = csvText.split('\n').map(line => line.trim()).filter(line => line.length > 0);
    if (lines.length < 2) return [];
    
    const headers = lines[0].split(',').map(h => h.trim());
    return lines.slice(1).map(line => {
        const values = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || line.split(',');
        const obj = {};
        headers.forEach((header, i) => {
            let val = values[i] ? values[i].trim() : "";
            if (val.startsWith('"') && val.endsWith('"')) {
                val = val.substring(1, val.length - 1);
            }
            obj[header] = val;
        });
        return obj;
    });
}

// UI Initialization
document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initSettings();
    initExportBtn();
    renderAll();
});

function initExportBtn() {
    const btn = document.getElementById('btn-export-csv');
    if(btn) {
        btn.addEventListener('click', () => {
            exportCSVReport();
        });
    }
}

function initNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.view-section');

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const targetTab = item.dataset.tab;
            
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');

            sections.forEach(sec => sec.classList.remove('active'));
            document.getElementById(`view-${targetTab}`).classList.add('active');

            // Update title
            const titles = {
                'home': 'Visão Geral',
                'sessions': 'Sessões Registradas',
                'analytics': 'Análise por Questão',
                'settings': 'Configurações'
            };
            document.getElementById('page-title').innerText = titles[targetTab];
        });
    });
}

function initSettings() {
    const themeColor = document.getElementById('theme-color');
    const colorHex = document.getElementById('color-hex');
    
    themeColor.addEventListener('input', (e) => {
        const color = e.target.value;
        document.documentElement.style.setProperty('--primary', color);
        colorHex.innerText = color;
        renderAll();
    });

    initFirebase();
}

function initFirebase() {
    const firebaseConfig = {
      apiKey: "AIzaSyC10_Z4irAY3MocJEIwuHLkfM_1ROrBVUQ",
      authDomain: "testedashboard3dvista.firebaseapp.com",
      databaseURL: "https://testedashboard3dvista-default-rtdb.firebaseio.com",
      projectId: "testedashboard3dvista",
      storageBucket: "testedashboard3dvista.firebasestorage.app",
      messagingSenderId: "467742071586",
      appId: "1:467742071586:web:997382ec1f8a2ed3c1e37b"
    };

    if (typeof firebase !== 'undefined') {
        if (!firebase.apps.length) {
            firebase.initializeApp(firebaseConfig);
        }
        const db = firebase.database();

        db.ref('page1').on('value', (snapshot) => {
            const data = snapshot.val();
            appData.page1 = data ? Object.values(data) : [];
            renderAll();
        });

        db.ref('page2').on('value', (snapshot) => {
            const data = snapshot.val();
            appData.page2 = data ? Object.values(data) : [];
            renderAll();
        });
    }
}

function renderAll() {
    renderHomeFilters();
    renderHomeView();
    renderSessionsView();
    renderAnalyticsFilters();
    renderAnalyticsView();
}

function renderHomeFilters() {
    const filter = document.getElementById('home-month-filter');
    const page2 = appData.page2;
    
    const months = new Set();
    page2.forEach(row => {
        const rawDate = row.Timestamp || row.timestamp || row.timestamp_;
        if (rawDate) {
            const date = new Date(rawDate);
            if (!isNaN(date)) {
                const monthStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
                months.add(monthStr);
            }
        }
    });

    const currentFilter = filter.value;
    filter.innerHTML = '<option value="all">Todos os Meses</option>';
    
    const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    
    Array.from(months).sort().forEach(m => {
        const [year, month] = m.split('-');
        const option = document.createElement('option');
        option.value = m;
        option.innerText = `${monthNames[parseInt(month)-1]} ${year}`;
        filter.appendChild(option);
    });

    if (months.has(currentFilter)) {
        filter.value = currentFilter;
    }

    if (!filter.hasAttribute('data-listener')) {
        filter.addEventListener('change', () => {
            renderHomeView();
        });
        filter.setAttribute('data-listener', 'true');
    }
}

function renderHomeView() {
    const monthFilter = document.getElementById('home-month-filter').value;
    let filteredData = appData.page2;

    if (monthFilter !== 'all') {
        filteredData = filteredData.filter(row => {
            const rawDate = row.Timestamp || row.timestamp || row.timestamp_;
            if(!rawDate) return false;
            const d = new Date(rawDate);
            if(isNaN(d)) return false;
            const mStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            return mStr === monthFilter;
        });
    }

    const totalSessions = filteredData.length;
    let totalPct = 0;
    let perfectSessions = 0;
    let errorSessions = 0;

    filteredData.forEach(row => {
        const pct = parseFloat(row.Percentage?.replace('%', '') || 0);
        totalPct += pct;
        if (pct === 100) {
            perfectSessions++;
        } else {
            errorSessions++;
        }
    });
    
    const avgScore = totalSessions > 0 ? (totalPct / totalSessions).toFixed(1) + '%' : '0%';

    document.getElementById('kpi-total-sessions').innerText = totalSessions;
    document.getElementById('kpi-avg-score').innerText = avgScore;

    renderHomeCharts(filteredData, monthFilter, perfectSessions, errorSessions);
}

function renderHomeCharts(data, filterMode, perfectCount, errorCount) {
    const primaryColor = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
    const errorColor = getComputedStyle(document.documentElement).getPropertyValue('--error').trim() || '#ef4444';
    const successColor = getComputedStyle(document.documentElement).getPropertyValue('--success').trim() || '#10b981';

    const grouped = {};
    data.forEach(row => {
        const rawDate = row.Timestamp || row.timestamp || row.timestamp_;
        if(!rawDate) return;
        const d = new Date(rawDate);
        if(isNaN(d)) return;

        let key;
        let label;
        if (filterMode === 'all') {
            const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
            key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            label = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
        } else {
            key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            label = `Dia ${d.getDate()}`;
        }

        if (!grouped[key]) {
            grouped[key] = { label, count: 0, sumPct: 0 };
        }
        grouped[key].count++;
        grouped[key].sumPct += parseFloat(row.Percentage?.replace('%', '') || 0);
    });

    const sortedKeys = Object.keys(grouped).sort();
    const labels = sortedKeys.map(k => grouped[k].label);
    const countData = sortedKeys.map(k => grouped[k].count);
    const avgPctData = sortedKeys.map(k => (grouped[k].sumPct / grouped[k].count).toFixed(1));

    if (trainingsChartInstance) trainingsChartInstance.destroy();
    if (performanceChartInstance) performanceChartInstance.destroy();
    if (perfectChartInstance) perfectChartInstance.destroy();

    const ctxTrain = document.getElementById('trainingsChart').getContext('2d');
    trainingsChartInstance = new Chart(ctxTrain, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Treinamentos Realizados',
                data: countData,
                backgroundColor: primaryColor,
                borderRadius: 4
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
        }
    });

    const ctxPerf = document.getElementById('performanceChart').getContext('2d');
    performanceChartInstance = new Chart(ctxPerf, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Aproveitamento Médio (%)',
                data: avgPctData,
                borderColor: primaryColor,
                backgroundColor: primaryColor + '33',
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, max: 100 } }
        }
    });

    const ctxPerfec = document.getElementById('perfectChart').getContext('2d');
    perfectChartInstance = new Chart(ctxPerfec, {
        type: 'doughnut',
        data: {
            labels: ['Sessões Perfeitas (100%)', 'Sessões com Erros'],
            datasets: [{
                data: [perfectCount, errorCount],
                backgroundColor: [successColor, errorColor],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            cutout: '70%',
            plugins: {
                legend: { position: 'bottom' }
            }
        }
    });
}

function renderSessionsView() {
    const tbody = document.querySelector('#sessions-table tbody');
    tbody.innerHTML = '';

    appData.page2.forEach(row => {
        const rawDate = row.Timestamp || row.timestamp || row.timestamp_ || '';
        const timestamp = rawDate ? new Date(rawDate).toLocaleString('pt-BR') : 'Data não enviada';
        
        const rawId = row.Session_ID || row.session_id || row.SessionId || '';
        const sessionId = rawId ? (rawId.includes('_') ? rawId.split('_')[1] : rawId) : 'ID ausente';
        
        const tq = row.Total_Questions || row.total_questions || row.TotalQuestions || '-';
        const tc = row.Total_Correct || row.total_correct || row.TotalCorrect || '-';
        const pct = row.Percentage || row.percentage || '-';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${timestamp}</td>
            <td>${sessionId}</td>
            <td>${tq}</td>
            <td>${tc}</td>
            <td><strong>${pct}</strong></td>
        `;
        tbody.appendChild(tr);
    });
}

function renderAnalyticsFilters() {
    const filter = document.getElementById('scene-filter');
    const scenes = new Set(appData.page1.map(r => r.Scene_Name));
    
    filter.innerHTML = '<option value="all">Todas as Cenas</option>';
    scenes.forEach(scene => {
        if(scene) {
            const option = document.createElement('option');
            option.value = scene;
            option.innerText = scene;
            filter.appendChild(option);
        }
    });

    if (!filter.hasAttribute('data-listener')) {
        filter.addEventListener('change', () => {
            renderAnalyticsView(filter.value);
        });
        filter.setAttribute('data-listener', 'true');
    }
}

function renderAnalyticsView(sceneFilter = 'all') {
    const grid = document.getElementById('questions-grid');
    grid.innerHTML = '';

    let filteredData = appData.page1;
    if (sceneFilter !== 'all') {
        filteredData = filteredData.filter(r => r.Scene_Name === sceneFilter);
    }

    const questionsMap = {};
    
    filteredData.forEach(row => {
        const key = `${row.Scene_Name} - Q${row.Question_Number}`;
        if (!questionsMap[key]) {
            questionsMap[key] = {
                scene: row.Scene_Name,
                qNum: row.Question_Number,
                subject: row.Subject || 'Sem Título',
                correct: 0,
                error: 0,
                total: 0
            };
        }
        questionsMap[key].total++;
        if (row.Is_Correct === 'Acerto' || parseInt(row.Score) > 0) {
            questionsMap[key].correct++;
        } else {
            questionsMap[key].error++;
        }
    });

    const qArray = Object.values(questionsMap).sort((a,b) => a.qNum - b.qNum);
    
    // Render Stacked Bar Chart
    const qLabels = qArray.map(q => `Q${q.qNum}: ${q.subject.substring(0, 30)}...`);
    const qCorrects = qArray.map(q => q.correct);
    const qErrors = qArray.map(q => q.error);

    if (questionsBarChartInstance) questionsBarChartInstance.destroy();
    
    const successColor = getComputedStyle(document.documentElement).getPropertyValue('--success').trim() || '#10b981';
    const errorColor = getComputedStyle(document.documentElement).getPropertyValue('--error').trim() || '#ef4444';

    const ctxQBar = document.getElementById('questionsBarChart').getContext('2d');
    questionsBarChartInstance = new Chart(ctxQBar, {
        type: 'bar',
        data: {
            labels: qLabels,
            datasets: [
                {
                    label: 'Acertos',
                    data: qCorrects,
                    backgroundColor: successColor
                },
                {
                    label: 'Erros',
                    data: qErrors,
                    backgroundColor: errorColor
                }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            indexAxis: 'y',
            scales: {
                x: { stacked: true, beginAtZero: true, ticks: { stepSize: 1 } },
                y: { stacked: true }
            }
        }
    });

    // Render Cards
    qArray.forEach(q => {
        const correctPct = q.total > 0 ? ((q.correct / q.total) * 100).toFixed(1) : 0;
        const errorPct = q.total > 0 ? ((q.error / q.total) * 100).toFixed(1) : 0;

        const card = document.createElement('div');
        card.className = 'question-card';
        card.innerHTML = `
            <div class="question-meta">${q.scene} • Questão ${q.qNum}</div>
            <h4>${q.subject}</h4>
            <div style="margin-top: 16px;">
                <div class="stats-labels">
                    <span class="text-success">${correctPct}% Acertos (${q.correct})</span>
                    <span class="text-error">${errorPct}% Erros (${q.error})</span>
                </div>
                <div class="stats-bar">
                    <div class="stats-correct" style="width: ${correctPct}%"></div>
                    <div class="stats-error" style="width: ${errorPct}%"></div>
                </div>
                <div style="font-size: 12px; color: var(--text-muted); text-align: right;">Total de respostas: ${q.total}</div>
            </div>
        `;
        grid.appendChild(card);
    });
}

function exportCSVReport() {
    const filter = document.getElementById('home-month-filter');
    const monthFilter = filter.value;

    // Filter page2
    let fPage2 = appData.page2;
    if (monthFilter !== 'all') {
        fPage2 = fPage2.filter(row => {
            const rawDate = row.Timestamp || row.timestamp || row.timestamp_;
            if(!rawDate) return false;
            const d = new Date(rawDate);
            if(isNaN(d)) return false;
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` === monthFilter;
        });
    }

    if (fPage2.length === 0) {
        alert("Não há dados para exportar neste período.");
        return;
    }

    const headers = ["Data/Hora", "ID da Sessão", "Total de Questões", "Acertos", "Aproveitamento"];
    const rows = [headers.join(",")];

    fPage2.forEach(row => {
        const rawDate = row.Timestamp || row.timestamp || row.timestamp_ || '';
        const timestamp = rawDate ? new Date(rawDate).toLocaleString('pt-BR') : '';
        const id = row.Session_ID || row.session_id || row.SessionId || '';
        const totalQ = row.Total_Questions || row.total_questions || row.TotalQuestions || '0';
        const totalC = row.Total_Correct || row.total_correct || row.TotalCorrect || '0';
        const pct = row.Percentage || row.percentage || '0%';
        
        rows.push([
            `"${timestamp}"`,
            `"${id}"`,
            totalQ,
            totalC,
            `"${pct}"`
        ].join(","));
    });

    const csvContent = "\uFEFF" + rows.join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `sessoes_3dvista_${monthFilter === 'all' ? 'todos_os_meses' : monthFilter}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
