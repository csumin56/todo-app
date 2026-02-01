// Created: 2026-02-01

'use strict';

/* =====================================================
   할 일 관리 앱 - 메인 애플리케이션

   기능:
   - 할 일 CRUD (추가, 조회, 수정, 삭제)
   - 카테고리별 분류 (업무, 개인, 공부)
   - 필터링 및 검색
   - 진행률 표시
   - localStorage 데이터 영속성
   ===================================================== */

/* =====================================================
   상수 정의
   ===================================================== */

/** 카테고리 정의 */
const CATEGORIES = Object.freeze({
    work: '업무',
    personal: '개인',
    study: '공부'
});

/** localStorage 키 */
const STORAGE_KEY = 'todos';
const THEME_KEY = 'theme';
const SORT_KEY = 'sortOrder';

/** 애니메이션 지속 시간 (ms) */
const ANIMATION_DURATION = 300;

/** 검색 디바운스 지연 (ms) */
const DEBOUNCE_DELAY = 150;

/** 카테고리 정렬 순서 */
const CATEGORY_ORDER = { work: 1, personal: 2, study: 3 };

/** 카테고리별 자동 분류 키워드 */
const CATEGORY_KEYWORDS = {
    work: [
        '회의', '미팅', '보고서', '프로젝트', '업무', '출근', '퇴근', '회사',
        '클라이언트', '고객', '발표', '프레젠테이션', 'PPT', '이메일', '메일',
        '전화', '콜', '일정', '마감', '데드라인', '기획', '개발', '디자인',
        '검토', '승인', '결재', '팀', '부서', '사무실', '출장', '야근'
    ],
    personal: [
        '장보기', '쇼핑', '청소', '빨래', '세탁', '요리', '식사', '병원',
        '약국', '은행', '운동', '헬스', '산책', '여행', '예약', '예매',
        '생일', '선물', '가족', '친구', '약속', '모임', '취미', '게임',
        '영화', '드라마', '넷플릭스', '유튜브', '집', '이사', '수리', '정리'
    ],
    study: [
        '공부', '학습', '강의', '수업', '과제', '숙제', '시험', '테스트',
        '책', '독서', '읽기', '영어', '언어', '자격증', '인강', '온라인강의',
        '노트', '정리', '복습', '예습', '문제', '풀이', '논문', '리서치',
        '연구', '프로그래밍', '코딩', '알고리즘', '튜토리얼', '강좌'
    ]
};

/* =====================================================
   전역 상태 변수
   ===================================================== */

/** 모든 할 일을 저장하는 배열 */
let todos = [];

/** 현재 필터 상태 ('all', 'work', 'personal', 'study') */
let currentFilter = 'all';

/** 현재 검색어 */
let searchQuery = '';

/** 현재 정렬 상태 ('manual', 'newest', 'oldest', 'category', 'completed') */
let currentSort = 'manual';

/** 검색 디바운스 타이머 */
let searchDebounceTimer = null;

/** 드래그 중인 항목 ID */
let draggedItemId = null;

/** 사용자가 수동으로 카테고리를 변경했는지 여부 */
let manualCategoryOverride = false;

/* =====================================================
   DOM 요소 참조
   ===================================================== */

/** DOM 요소 캐싱 */
const DOM = {
    // 헤더 영역
    themeToggle: document.getElementById('theme-toggle'),
    remainingBadge: document.getElementById('remaining-badge'),
    themeColorMeta: document.getElementById('theme-color-meta'),

    // 입력 영역
    todoInput: document.getElementById('todo-input'),
    categorySelect: document.getElementById('category-select'),
    addBtn: document.getElementById('add-btn'),

    // 검색 영역
    searchInput: document.getElementById('search-input'),
    searchClear: document.getElementById('search-clear'),

    // 통계 영역
    statTotal: document.getElementById('stat-total'),
    statActive: document.getElementById('stat-active'),
    statCompleted: document.getElementById('stat-completed'),

    // 필터 영역
    filterSection: document.getElementById('filter-section'),
    filterBtns: document.querySelectorAll('.filter-btn'),
    filterCounts: document.querySelectorAll('.filter-count'),

    // 액션 영역
    clearCompletedBtn: document.getElementById('clear-completed-btn'),
    exportBtn: document.getElementById('export-btn'),
    importBtn: document.getElementById('import-btn'),
    importFile: document.getElementById('import-file'),

    // 정렬 영역
    sortSelect: document.getElementById('sort-select'),
    dragHint: document.getElementById('drag-hint'),

    // 할 일 목록
    todoList: document.getElementById('todo-list'),

    // 진행률
    progressPercentage: document.getElementById('progress-percentage'),
    progressFill: document.getElementById('progress-fill'),
    progressBar: document.getElementById('progress-bar'),
    progressDashboard: document.getElementById('progress-dashboard'),

    // 카테고리별 진행률
    categoryProgress: {
        work: {
            text: document.getElementById('progress-work-text'),
            fill: document.getElementById('progress-work-fill')
        },
        personal: {
            text: document.getElementById('progress-personal-text'),
            fill: document.getElementById('progress-personal-fill')
        },
        study: {
            text: document.getElementById('progress-study-text'),
            fill: document.getElementById('progress-study-fill')
        }
    },
    categoryProgressItems: document.querySelectorAll('.category-progress-item'),

    // 토스트
    toast: document.getElementById('toast')
};

/* =====================================================
   유틸리티 함수
   ===================================================== */

/**
 * 고유 ID 생성 (타임스탬프 + 랜덤값 조합)
 * @returns {string} 고유 ID 문자열
 */
function generateId() {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    return `${timestamp}-${random}`;
}

/**
 * HTML 특수문자 이스케이프 (XSS 방지)
 * @param {string} text - 이스케이프할 텍스트
 * @returns {string} 이스케이프된 텍스트
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * ISO 날짜 문자열을 로컬 형식으로 변환
 * @param {string} isoString - ISO 8601 날짜 문자열
 * @returns {string} 로컬 형식 날짜 문자열
 */
function formatDate(isoString) {
    try {
        const date = new Date(isoString);
        return date.toLocaleDateString('ko-KR', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return '';
    }
}

/**
 * 입력 필드 흔들림 효과 적용
 * @param {HTMLElement} element - 흔들림 효과를 적용할 요소
 */
function shakeElement(element) {
    element.classList.add('shake');
    setTimeout(() => element.classList.remove('shake'), 500);
}

/**
 * 토스트 메시지 표시
 * @param {string} message - 표시할 메시지
 * @param {string} type - 메시지 유형 ('error', 'success', 'info')
 */
function showToast(message, type = 'info') {
    DOM.toast.textContent = message;
    DOM.toast.className = `toast ${type}`;
    DOM.toast.hidden = false;

    // 표시 애니메이션
    requestAnimationFrame(() => {
        DOM.toast.classList.add('show');
    });

    // 3초 후 숨김
    setTimeout(() => {
        DOM.toast.classList.remove('show');
        setTimeout(() => {
            DOM.toast.hidden = true;
        }, ANIMATION_DURATION);
    }, 3000);
}

/**
 * localStorage 지원 여부 확인
 * @returns {boolean} 지원 여부
 */
function isLocalStorageSupported() {
    try {
        const test = '__storage_test__';
        localStorage.setItem(test, test);
        localStorage.removeItem(test);
        return true;
    } catch {
        return false;
    }
}

/**
 * 디바운스 함수
 * @param {Function} func - 실행할 함수
 * @param {number} delay - 지연 시간 (ms)
 * @returns {Function} 디바운스된 함수
 */
function debounce(func, delay) {
    let timeoutId;
    return function(...args) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => func.apply(this, args), delay);
    };
}

/**
 * 텍스트에서 카테고리 자동 추론
 * @param {string} text - 분석할 텍스트
 * @returns {string|null} 추론된 카테고리 또는 null
 */
function detectCategory(text) {
    if (!text || typeof text !== 'string') return null;

    const lowerText = text.toLowerCase();

    // 각 카테고리별 매칭 점수 계산
    const scores = {
        work: 0,
        personal: 0,
        study: 0
    };

    for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
        for (const keyword of keywords) {
            if (lowerText.includes(keyword.toLowerCase())) {
                scores[category]++;
            }
        }
    }

    // 가장 높은 점수의 카테고리 찾기
    let maxScore = 0;
    let detectedCategory = null;

    for (const [category, score] of Object.entries(scores)) {
        if (score > maxScore) {
            maxScore = score;
            detectedCategory = category;
        }
    }

    return maxScore > 0 ? detectedCategory : null;
}

/* =====================================================
   localStorage 관리 함수
   ===================================================== */

/**
 * todos 배열을 localStorage에 JSON 형태로 저장
 * @returns {boolean} 저장 성공 여부
 */
function saveTodos() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
        return true;
    } catch (error) {
        console.error('localStorage 저장 실패:', error);
        showToast('데이터 저장에 실패했습니다.', 'error');
        return false;
    }
}

/**
 * localStorage에서 할 일 데이터를 로드
 * @returns {Array} 저장된 할 일 배열
 */
function loadTodos() {
    try {
        const data = localStorage.getItem(STORAGE_KEY);
        if (!data) return [];

        const parsed = JSON.parse(data);

        // 데이터 유효성 검증
        if (!Array.isArray(parsed)) {
            console.warn('잘못된 데이터 형식, 초기화합니다.');
            return [];
        }

        // 각 항목 유효성 검증 및 정규화
        return parsed.filter(item => {
            return item &&
                typeof item.id === 'string' &&
                typeof item.content === 'string' &&
                typeof item.category === 'string' &&
                typeof item.completed === 'boolean';
        }).map(item => ({
            id: item.id,
            content: item.content,
            category: CATEGORIES[item.category] ? item.category : 'work',
            completed: item.completed,
            createdAt: item.createdAt || new Date().toISOString()
        }));
    } catch (error) {
        console.error('localStorage 로드 실패:', error);
        showToast('데이터 로드에 실패했습니다.', 'error');
        return [];
    }
}

/* =====================================================
   테마 관리 함수
   ===================================================== */

/**
 * 저장된 테마 로드 또는 시스템 설정 감지
 * @returns {string} 'light' 또는 'dark'
 */
function getPreferredTheme() {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme) return savedTheme;

    // 시스템 설정 감지
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
    }
    return 'light';
}

/**
 * 테마 적용
 * @param {string} theme - 'light' 또는 'dark'
 */
function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);

    // 메타 테마 색상 업데이트
    if (DOM.themeColorMeta) {
        DOM.themeColorMeta.content = theme === 'dark' ? '#16213e' : '#2196F3';
    }
}

/**
 * 테마 토글
 */
function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    applyTheme(newTheme);
}

/* =====================================================
   정렬 관리 함수
   ===================================================== */

/**
 * 저장된 정렬 설정 로드
 * @returns {string} 정렬 옵션
 */
function loadSortPreference() {
    return localStorage.getItem(SORT_KEY) || 'manual';
}

/**
 * 정렬 설정 저장
 * @param {string} sort - 정렬 옵션
 */
function saveSortPreference(sort) {
    localStorage.setItem(SORT_KEY, sort);
}

/**
 * 할 일 배열 정렬
 * @param {Array} todoArray - 정렬할 배열
 * @param {string} sortType - 정렬 유형
 * @returns {Array} 정렬된 배열
 */
function sortTodos(todoArray, sortType) {
    const sorted = [...todoArray];

    switch (sortType) {
        case 'newest':
            sorted.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            break;
        case 'oldest':
            sorted.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
            break;
        case 'category':
            sorted.sort((a, b) => {
                const orderDiff = CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category];
                if (orderDiff !== 0) return orderDiff;
                return new Date(b.createdAt) - new Date(a.createdAt);
            });
            break;
        case 'completed':
            sorted.sort((a, b) => {
                if (a.completed === b.completed) {
                    return new Date(b.createdAt) - new Date(a.createdAt);
                }
                return a.completed ? 1 : -1;
            });
            break;
        case 'manual':
        default:
            // 수동 정렬은 원래 순서 유지
            break;
    }

    return sorted;
}

/* =====================================================
   데이터 내보내기/가져오기 함수
   ===================================================== */

/**
 * 데이터를 JSON 파일로 내보내기
 */
function exportData() {
    const exportData = {
        version: '1.0',
        exportedAt: new Date().toISOString(),
        todos: todos
    };

    const json = JSON.stringify(exportData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `todos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast(`${todos.length}개 항목을 내보냈습니다.`, 'success');
}

/**
 * JSON 파일에서 데이터 가져오기
 * @param {File} file - 가져올 파일
 */
function importData(file) {
    const reader = new FileReader();

    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);

            // 데이터 형식 검증
            let importedTodos;
            if (Array.isArray(data)) {
                importedTodos = data;
            } else if (data.todos && Array.isArray(data.todos)) {
                importedTodos = data.todos;
            } else {
                throw new Error('잘못된 데이터 형식입니다.');
            }

            // 각 항목 유효성 검증
            const validTodos = importedTodos.filter(item => {
                return item &&
                    typeof item.id === 'string' &&
                    typeof item.content === 'string' &&
                    typeof item.category === 'string' &&
                    typeof item.completed === 'boolean';
            }).map(item => ({
                id: item.id,
                content: item.content,
                category: CATEGORIES[item.category] ? item.category : 'work',
                completed: item.completed,
                createdAt: item.createdAt || new Date().toISOString()
            }));

            if (validTodos.length === 0) {
                showToast('가져올 수 있는 유효한 항목이 없습니다.', 'error');
                return;
            }

            // 현재 데이터 백업 확인
            const currentCount = todos.length;
            let message = `${validTodos.length}개 항목을 가져오시겠습니까?`;

            if (currentCount > 0) {
                message = `현재 ${currentCount}개 항목이 있습니다.\n` +
                          `${validTodos.length}개 항목을 가져오면 기존 데이터가 대체됩니다.\n` +
                          `계속하시겠습니까?`;
            }

            if (confirm(message)) {
                todos = validTodos;
                saveTodos();
                updateUI();
                showToast(`${validTodos.length}개 항목을 가져왔습니다.`, 'success');
            }
        } catch (error) {
            console.error('데이터 가져오기 실패:', error);
            showToast('파일을 읽을 수 없습니다. 올바른 JSON 파일인지 확인하세요.', 'error');
        }
    };

    reader.onerror = () => {
        showToast('파일을 읽는 중 오류가 발생했습니다.', 'error');
    };

    reader.readAsText(file);
}

/* =====================================================
   드래그 앤 드롭 함수
   ===================================================== */

/**
 * 할 일 항목 순서 변경
 * @param {string} draggedId - 드래그된 항목 ID
 * @param {string} targetId - 대상 항목 ID
 */
function reorderTodo(draggedId, targetId) {
    const draggedIndex = todos.findIndex(t => t.id === draggedId);
    const targetIndex = todos.findIndex(t => t.id === targetId);

    if (draggedIndex === -1 || targetIndex === -1) return;

    const [draggedItem] = todos.splice(draggedIndex, 1);
    todos.splice(targetIndex, 0, draggedItem);

    saveTodos();
    renderTodos();
}

/* =====================================================
   CRUD 함수 (데이터 관리)
   ===================================================== */

/**
 * 새로운 할 일 추가
 * @param {string} content - 할 일 내용
 * @param {string} category - 카테고리 ('work', 'personal', 'study')
 * @returns {Object|null} 생성된 todo 객체 또는 null
 */
function addTodo(content, category) {
    // 입력 검증
    if (!content || typeof content !== 'string') {
        return null;
    }

    const trimmedContent = content.trim();
    if (!trimmedContent) {
        return null;
    }

    // 카테고리 검증
    const validCategory = CATEGORIES[category] ? category : 'work';

    const todo = {
        id: generateId(),
        content: trimmedContent,
        category: validCategory,
        completed: false,
        createdAt: new Date().toISOString()
    };

    todos.push(todo);
    saveTodos();

    return todo;
}

/**
 * 기존 할 일 수정
 * @param {string} id - 수정할 할 일의 ID
 * @param {Object} updates - 수정할 속성들
 * @returns {boolean} 수정 성공 여부
 */
function updateTodo(id, updates) {
    const index = todos.findIndex(todo => todo.id === id);
    if (index === -1) return false;

    // 허용된 필드만 업데이트
    const allowedFields = ['content', 'category', 'completed'];
    const safeUpdates = {};

    for (const field of allowedFields) {
        if (updates.hasOwnProperty(field)) {
            if (field === 'content') {
                const trimmed = String(updates.content).trim();
                if (trimmed) safeUpdates.content = trimmed;
            } else if (field === 'category') {
                if (CATEGORIES[updates.category]) {
                    safeUpdates.category = updates.category;
                }
            } else if (field === 'completed') {
                safeUpdates.completed = Boolean(updates.completed);
            }
        }
    }

    todos[index] = { ...todos[index], ...safeUpdates };
    saveTodos();

    return true;
}

/**
 * 할 일 삭제
 * @param {string} id - 삭제할 할 일의 ID
 * @returns {boolean} 삭제 성공 여부
 */
function deleteTodo(id) {
    const originalLength = todos.length;
    todos = todos.filter(todo => todo.id !== id);

    if (todos.length < originalLength) {
        saveTodos();
        return true;
    }
    return false;
}

/**
 * 할 일 완료 상태 토글
 * @param {string} id - 토글할 할 일의 ID
 * @returns {boolean} 토글 성공 여부
 */
function toggleTodo(id) {
    const todo = todos.find(todo => todo.id === id);
    if (!todo) return false;

    todo.completed = !todo.completed;
    saveTodos();
    return true;
}

/**
 * 완료된 할 일 모두 삭제
 * @returns {number} 삭제된 항목 수
 */
function clearCompletedTodos() {
    const originalLength = todos.length;
    todos = todos.filter(todo => !todo.completed);
    const deletedCount = originalLength - todos.length;

    if (deletedCount > 0) {
        saveTodos();
    }
    return deletedCount;
}

/* =====================================================
   필터링 및 통계 함수
   ===================================================== */

/**
 * 현재 필터, 검색어, 정렬에 따라 필터링된 할 일 배열 반환
 * @returns {Array} 필터링 및 정렬된 할 일 배열
 */
function getFilteredTodos() {
    let filtered = todos;

    // 카테고리 필터 적용
    if (currentFilter !== 'all') {
        filtered = filtered.filter(todo => todo.category === currentFilter);
    }

    // 검색어 필터 적용
    if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        filtered = filtered.filter(todo =>
            todo.content.toLowerCase().includes(query)
        );
    }

    // 정렬 적용
    filtered = sortTodos(filtered, currentSort);

    return filtered;
}

/**
 * 통계 정보 계산
 * @returns {Object} 통계 정보
 */
function getStats() {
    const total = todos.length;
    const completed = todos.filter(todo => todo.completed).length;
    const active = total - completed;
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

    // 카테고리별 개수
    const byCategory = {
        all: total,
        work: todos.filter(todo => todo.category === 'work').length,
        personal: todos.filter(todo => todo.category === 'personal').length,
        study: todos.filter(todo => todo.category === 'study').length
    };

    return { total, completed, active, percentage, byCategory };
}

/**
 * 카테고리별 통계 정보 계산
 * @param {string} category - 카테고리 ('work', 'personal', 'study')
 * @returns {Object} { total, completed, percentage }
 */
function getCategoryStats(category) {
    const categoryTodos = todos.filter(todo => todo.category === category);
    const total = categoryTodos.length;
    const completed = categoryTodos.filter(todo => todo.completed).length;
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

    return { total, completed, percentage };
}

/* =====================================================
   렌더링 함수
   ===================================================== */

/**
 * 텍스트에서 검색어 하이라이트
 * @param {string} text - 원본 텍스트
 * @param {string} query - 검색어
 * @returns {string} 하이라이트된 HTML
 */
function highlightText(text, query) {
    if (!query.trim()) return escapeHtml(text);

    const escaped = escapeHtml(text);
    const queryLower = query.toLowerCase().trim();
    const textLower = text.toLowerCase();
    const index = textLower.indexOf(queryLower);

    if (index === -1) return escaped;

    const before = escapeHtml(text.substring(0, index));
    const match = escapeHtml(text.substring(index, index + query.length));
    const after = escapeHtml(text.substring(index + query.length));

    return `${before}<mark class="highlight">${match}</mark>${after}`;
}

/**
 * 할 일 목록 렌더링 (DocumentFragment 사용으로 성능 최적화)
 */
function renderTodos() {
    const filtered = getFilteredTodos();
    const isManualSort = currentSort === 'manual';

    if (filtered.length === 0) {
        let message;
        if (searchQuery.trim()) {
            message = `"${escapeHtml(searchQuery)}" 검색 결과가 없습니다.`;
        } else if (currentFilter === 'all') {
            message = '할 일이 없습니다. 새로운 할 일을 추가해보세요!';
        } else {
            message = `${CATEGORIES[currentFilter]} 카테고리에 할 일이 없습니다.`;
        }
        DOM.todoList.innerHTML = `<div class="empty-state" role="status">${message}</div>`;
        return;
    }

    // DocumentFragment를 사용하여 배치 DOM 업데이트
    const fragment = document.createDocumentFragment();

    filtered.forEach(todo => {
        const article = document.createElement('article');
        article.className = `todo-item ${todo.completed ? 'completed' : ''}`;
        article.dataset.id = todo.id;
        article.setAttribute('role', 'listitem');
        article.setAttribute('tabindex', '0');

        // 수동 정렬 모드에서만 드래그 가능
        if (isManualSort) {
            article.setAttribute('draggable', 'true');
        }

        article.innerHTML = `
            ${isManualSort ? '<span class="drag-handle" aria-label="드래그하여 순서 변경">⠿</span>' : ''}
            <input
                type="checkbox"
                class="todo-checkbox"
                ${todo.completed ? 'checked' : ''}
                aria-label="${todo.completed ? '완료 취소' : '완료 처리'}: ${escapeHtml(todo.content)}"
            >
            <span class="category-badge ${todo.category}" aria-label="카테고리: ${CATEGORIES[todo.category]}">
                ${CATEGORIES[todo.category]}
            </span>
            <div class="todo-content">
                <span class="todo-text">${highlightText(todo.content, searchQuery)}</span>
                <span class="todo-date">${formatDate(todo.createdAt)}</span>
            </div>
            <div class="todo-actions">
                <button class="edit-btn" aria-label="${escapeHtml(todo.content)} 수정">수정</button>
                <button class="delete-btn" aria-label="${escapeHtml(todo.content)} 삭제">삭제</button>
            </div>
        `;

        fragment.appendChild(article);
    });

    // 한 번에 DOM 업데이트
    DOM.todoList.innerHTML = '';
    DOM.todoList.appendChild(fragment);
}

/**
 * 진행률 UI 업데이트
 */
function renderProgress() {
    const { percentage } = getStats();

    DOM.progressPercentage.textContent = `${percentage}%`;
    DOM.progressFill.style.width = `${percentage}%`;

    // 접근성: progressbar 속성 업데이트
    DOM.progressBar.setAttribute('aria-valuenow', percentage);
}

/**
 * 통계 UI 업데이트
 */
function renderStats() {
    const { total, active, completed } = getStats();

    DOM.statTotal.textContent = total;
    DOM.statActive.textContent = active;
    DOM.statCompleted.textContent = completed;
}

/**
 * 필터 버튼 카운트 업데이트
 */
function renderFilterCounts() {
    const { byCategory } = getStats();

    DOM.filterCounts.forEach(countEl => {
        const filter = countEl.dataset.count;
        countEl.textContent = byCategory[filter] || 0;
    });
}

/**
 * 카테고리별 진행률 렌더링
 */
function renderCategoryProgress() {
    const categories = ['work', 'personal', 'study'];

    categories.forEach(category => {
        const { total, completed, percentage } = getCategoryStats(category);
        const elements = DOM.categoryProgress[category];

        if (elements.text && elements.fill) {
            elements.text.textContent = `${completed}/${total}`;
            elements.fill.style.width = `${percentage}%`;
        }
    });
}

/**
 * 남은 할 일 뱃지 업데이트
 */
function renderRemainingBadge() {
    const { active } = getStats();

    if (active > 0) {
        DOM.remainingBadge.textContent = active;
        DOM.remainingBadge.hidden = false;
    } else {
        DOM.remainingBadge.hidden = true;
    }
}

/**
 * 카테고리 진행률 아이템 활성 상태 업데이트
 */
function updateCategoryProgressActive() {
    DOM.categoryProgressItems.forEach(item => {
        const category = item.dataset.category;
        item.classList.toggle('active', currentFilter === category);
    });
}

/**
 * 버튼 상태 업데이트
 */
function updateButtonStates() {
    const inputValue = DOM.todoInput.value.trim();
    const { completed } = getStats();

    // 추가 버튼 활성화/비활성화
    DOM.addBtn.disabled = !inputValue;

    // 완료 항목 삭제 버튼 활성화/비활성화
    DOM.clearCompletedBtn.disabled = completed === 0;
}

/**
 * 전체 UI 갱신
 */
function updateUI() {
    renderTodos();
    renderProgress();
    renderStats();
    renderFilterCounts();
    renderCategoryProgress();
    renderRemainingBadge();
    updateCategoryProgressActive();
    updateButtonStates();
}

/* =====================================================
   이벤트 핸들러
   ===================================================== */

/**
 * 할 일 추가 핸들러
 */
function handleAddTodo() {
    const content = DOM.todoInput.value.trim();

    if (!content) {
        shakeElement(DOM.todoInput);
        DOM.todoInput.focus();
        return;
    }

    const category = DOM.categorySelect.value;
    const todo = addTodo(content, category);

    if (todo) {
        DOM.todoInput.value = '';
        DOM.todoInput.focus();
        // 자동 카테고리 플래그 초기화
        manualCategoryOverride = false;
        updateUI();
    }
}

/**
 * 할 일 완료 토글 핸들러
 * @param {string} id - 토글할 할 일의 ID
 * @param {HTMLElement} itemElement - 할 일 항목 요소
 */
function handleToggleTodo(id, itemElement) {
    toggleTodo(id);

    // 부드러운 전환을 위한 클래스 토글
    const todo = todos.find(t => t.id === id);
    if (todo) {
        itemElement.classList.toggle('completed', todo.completed);
    }

    updateUI();
}

/**
 * 할 일 삭제 핸들러
 * @param {string} id - 삭제할 할 일의 ID
 * @param {HTMLElement} itemElement - 할 일 항목 요소
 */
function handleDeleteTodo(id, itemElement) {
    const todo = todos.find(t => t.id === id);
    if (!todo) return;

    const confirmed = confirm(`"${todo.content}" 항목을 삭제하시겠습니까?`);

    if (confirmed) {
        // 슬라이드 아웃 애니메이션
        itemElement.classList.add('removing');

        setTimeout(() => {
            deleteTodo(id);
            updateUI();
        }, ANIMATION_DURATION);
    }
}

/**
 * 할 일 수정 핸들러 (모달)
 * @param {string} id - 수정할 할 일의 ID
 */
function handleEditTodo(id) {
    const todo = todos.find(t => t.id === id);
    if (!todo) return;

    // 모달 생성
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'modal-title');

    modal.innerHTML = `
        <div class="modal">
            <h3 id="modal-title">할 일 수정</h3>
            <div class="modal-field">
                <label for="edit-content">내용</label>
                <input
                    type="text"
                    id="edit-content"
                    value="${escapeHtml(todo.content)}"
                    maxlength="100"
                    autocomplete="off"
                >
            </div>
            <div class="modal-field">
                <label for="edit-category">카테고리</label>
                <select id="edit-category">
                    ${Object.entries(CATEGORIES).map(([key, label]) =>
                        `<option value="${key}" ${todo.category === key ? 'selected' : ''}>${label}</option>`
                    ).join('')}
                </select>
            </div>
            <div class="modal-actions">
                <button class="modal-btn cancel" type="button">취소</button>
                <button class="modal-btn save" type="button">저장</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // 요소 참조
    const editContent = modal.querySelector('#edit-content');
    const editCategory = modal.querySelector('#edit-category');
    const cancelBtn = modal.querySelector('.modal-btn.cancel');
    const saveBtn = modal.querySelector('.modal-btn.save');

    // 포커스 설정
    editContent.focus();
    editContent.select();

    // 모달 닫기
    const closeModal = () => {
        modal.remove();
        // 포커스를 원래 항목으로 복원
        const item = document.querySelector(`[data-id="${id}"]`);
        if (item) item.focus();
    };

    // 저장
    const saveChanges = () => {
        const newContent = editContent.value.trim();

        if (!newContent) {
            shakeElement(editContent);
            return;
        }

        updateTodo(id, {
            content: newContent,
            category: editCategory.value
        });

        closeModal();
        updateUI();
    };

    // 이벤트 리스너
    cancelBtn.addEventListener('click', closeModal);
    saveBtn.addEventListener('click', saveChanges);

    editContent.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            saveChanges();
        }
    });

    modal.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();

        // Tab 트래핑
        if (e.key === 'Tab') {
            const focusable = modal.querySelectorAll('input, select, button');
            const first = focusable[0];
            const last = focusable[focusable.length - 1];

            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    });

    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });
}

/**
 * 필터 변경 핸들러
 * @param {string} filter - 새 필터 값
 * @param {boolean} updateCategory - 카테고리 선택도 변경할지 여부
 */
function handleFilterChange(filter, updateCategory = true) {
    currentFilter = filter;

    // 버튼 상태 업데이트
    DOM.filterBtns.forEach(btn => {
        const isActive = btn.dataset.filter === filter;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive);
    });

    // 특정 카테고리 필터 선택 시 입력 카테고리도 변경
    if (updateCategory && filter !== 'all' && CATEGORIES[filter]) {
        setCategorySelect(filter);
    }

    updateUI();
}

/**
 * 검색어 변경 핸들러 (디바운스 적용)
 */
function handleSearchInput() {
    searchQuery = DOM.searchInput.value;

    // 검색어 지우기 버튼 표시/숨김
    DOM.searchClear.hidden = !searchQuery;

    // 디바운스로 성능 최적화
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
        renderTodos();
    }, DEBOUNCE_DELAY);
}

/**
 * 검색어 초기화 핸들러
 */
function handleSearchClear() {
    DOM.searchInput.value = '';
    searchQuery = '';
    DOM.searchClear.hidden = true;
    DOM.searchInput.focus();
    renderTodos();
}

/**
 * 카테고리 선택 자동 설정
 * @param {string} category - 카테고리 ('work', 'personal', 'study')
 * @param {boolean} setManualFlag - 수동 선택 플래그 설정 여부 (기본값: true)
 */
function setCategorySelect(category, setManualFlag = true) {
    if (CATEGORIES[category]) {
        DOM.categorySelect.value = category;
        if (setManualFlag) {
            manualCategoryOverride = true;
        }
    }
}

/**
 * 카테고리 진행률 클릭 핸들러
 * @param {string} category - 카테고리 ('work', 'personal', 'study')
 */
function handleCategoryProgressClick(category) {
    // 같은 카테고리 클릭 시 전체로 전환
    if (currentFilter === category) {
        handleFilterChange('all', false);
    } else {
        handleFilterChange(category);
    }
}

/**
 * 할 일 목록의 카테고리 뱃지 클릭 핸들러
 * @param {string} category - 카테고리 ('work', 'personal', 'study')
 */
function handleCategoryBadgeClick(category) {
    setCategorySelect(category);
    showToast(`카테고리가 "${CATEGORIES[category]}"(으)로 변경되었습니다.`, 'info');
}

/**
 * 완료 항목 삭제 핸들러
 */
function handleClearCompleted() {
    const { completed } = getStats();
    if (completed === 0) return;

    const confirmed = confirm(`완료된 ${completed}개 항목을 모두 삭제하시겠습니까?`);

    if (confirmed) {
        const deletedCount = clearCompletedTodos();
        updateUI();
        showToast(`${deletedCount}개 항목이 삭제되었습니다.`, 'success');
    }
}

/**
 * 할 일 목록 클릭 이벤트 핸들러 (이벤트 위임)
 * @param {Event} e - 클릭 이벤트
 */
function handleTodoListClick(e) {
    const item = e.target.closest('.todo-item');
    if (!item) return;

    const id = item.dataset.id;

    if (e.target.classList.contains('todo-checkbox')) {
        handleToggleTodo(id, item);
    } else if (e.target.classList.contains('edit-btn')) {
        handleEditTodo(id);
    } else if (e.target.classList.contains('delete-btn')) {
        handleDeleteTodo(id, item);
    } else if (e.target.classList.contains('category-badge')) {
        // 카테고리 뱃지 클릭 시 입력 카테고리 변경
        const todo = todos.find(t => t.id === id);
        if (todo) {
            handleCategoryBadgeClick(todo.category);
        }
    }
}

/**
 * 키보드 네비게이션 핸들러
 * @param {KeyboardEvent} e - 키보드 이벤트
 */
function handleTodoListKeydown(e) {
    const item = e.target.closest('.todo-item');
    if (!item) return;

    const id = item.dataset.id;

    if (e.key === 'Enter' || e.key === ' ') {
        if (e.target === item) {
            e.preventDefault();
            // 항목 자체에서 Enter/Space: 체크박스 토글
            handleToggleTodo(id, item);
        }
    } else if (e.key === 'Delete') {
        e.preventDefault();
        handleDeleteTodo(id, item);
    } else if (e.key === 'e' || e.key === 'E') {
        if (!e.target.matches('input, select, textarea')) {
            e.preventDefault();
            handleEditTodo(id);
        }
    }
}

/**
 * 입력 필드 변경 핸들러 (자동 카테고리 분류 포함)
 */
function handleInputChange() {
    updateButtonStates();

    // 사용자가 수동으로 카테고리를 변경하지 않았을 때만 자동 분류
    if (!manualCategoryOverride) {
        const text = DOM.todoInput.value;
        const detectedCategory = detectCategory(text);

        if (detectedCategory && DOM.categorySelect.value !== detectedCategory) {
            DOM.categorySelect.value = detectedCategory;
            highlightCategoryChange();
        }
    }
}

/**
 * 카테고리 자동 변경 시 시각적 피드백
 */
function highlightCategoryChange() {
    DOM.categorySelect.classList.add('auto-detected');
    setTimeout(() => {
        DOM.categorySelect.classList.remove('auto-detected');
    }, 500);
}

/**
 * 카테고리 수동 선택 핸들러
 */
function handleCategoryManualChange() {
    manualCategoryOverride = true;
}

/**
 * 정렬 변경 핸들러
 */
function handleSortChange() {
    currentSort = DOM.sortSelect.value;
    saveSortPreference(currentSort);

    // 드래그 힌트 표시/숨김
    DOM.dragHint.hidden = currentSort !== 'manual';

    renderTodos();
}

/**
 * 내보내기 버튼 핸들러
 */
function handleExport() {
    if (todos.length === 0) {
        showToast('내보낼 데이터가 없습니다.', 'error');
        return;
    }
    exportData();
}

/**
 * 가져오기 버튼 핸들러
 */
function handleImport() {
    DOM.importFile.click();
}

/**
 * 파일 선택 핸들러
 * @param {Event} e - 변경 이벤트
 */
function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
        importData(file);
        // 같은 파일 다시 선택할 수 있도록 초기화
        e.target.value = '';
    }
}

/**
 * 드래그 시작 핸들러
 * @param {DragEvent} e - 드래그 이벤트
 */
function handleDragStart(e) {
    const item = e.target.closest('.todo-item');
    if (!item || currentSort !== 'manual') return;

    draggedItemId = item.dataset.id;
    item.classList.add('dragging');

    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', draggedItemId);
}

/**
 * 드래그 종료 핸들러
 * @param {DragEvent} e - 드래그 이벤트
 */
function handleDragEnd(e) {
    const item = e.target.closest('.todo-item');
    if (item) {
        item.classList.remove('dragging');
    }
    draggedItemId = null;

    // 모든 드래그 오버 스타일 제거
    document.querySelectorAll('.todo-item.drag-over').forEach(el => {
        el.classList.remove('drag-over');
    });
}

/**
 * 드래그 오버 핸들러
 * @param {DragEvent} e - 드래그 이벤트
 */
function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const item = e.target.closest('.todo-item');
    if (!item || item.dataset.id === draggedItemId) return;

    // 기존 드래그 오버 스타일 제거
    document.querySelectorAll('.todo-item.drag-over').forEach(el => {
        if (el !== item) el.classList.remove('drag-over');
    });

    item.classList.add('drag-over');
}

/**
 * 드래그 리브 핸들러
 * @param {DragEvent} e - 드래그 이벤트
 */
function handleDragLeave(e) {
    const item = e.target.closest('.todo-item');
    if (item) {
        item.classList.remove('drag-over');
    }
}

/**
 * 드롭 핸들러
 * @param {DragEvent} e - 드래그 이벤트
 */
function handleDrop(e) {
    e.preventDefault();

    const item = e.target.closest('.todo-item');
    if (!item || !draggedItemId || item.dataset.id === draggedItemId) return;

    item.classList.remove('drag-over');
    reorderTodo(draggedItemId, item.dataset.id);
    draggedItemId = null;
}

/**
 * 전역 키보드 단축키 핸들러
 * @param {KeyboardEvent} e - 키보드 이벤트
 */
function handleGlobalKeydown(e) {
    // 모달이 열려있으면 무시
    if (document.querySelector('.modal-overlay')) return;

    // 입력 요소에서는 Alt 단축키만 처리
    const isInputFocused = document.activeElement.matches('input, select, textarea');

    if (e.altKey) {
        switch (e.key.toLowerCase()) {
            case 'n':
                // Alt+N: 새 할 일 입력창 포커스
                e.preventDefault();
                DOM.todoInput.focus();
                DOM.todoInput.select();
                break;
            case '1':
                // Alt+1: 전체 필터
                e.preventDefault();
                handleFilterChange('all');
                break;
            case '2':
                // Alt+2: 업무 필터
                e.preventDefault();
                handleFilterChange('work');
                break;
            case '3':
                // Alt+3: 개인 필터
                e.preventDefault();
                handleFilterChange('personal');
                break;
            case '4':
                // Alt+4: 공부 필터
                e.preventDefault();
                handleFilterChange('study');
                break;
        }
    }
}

/* =====================================================
   이벤트 리스너 등록
   ===================================================== */

/**
 * 모든 이벤트 리스너 바인딩
 */
function bindEvents() {
    // 테마 토글
    DOM.themeToggle.addEventListener('click', toggleTheme);

    // 추가 버튼
    DOM.addBtn.addEventListener('click', handleAddTodo);

    // 입력 필드
    DOM.todoInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAddTodo();
        }
    });

    DOM.todoInput.addEventListener('input', handleInputChange);

    // 카테고리 수동 선택
    DOM.categorySelect.addEventListener('change', handleCategoryManualChange);

    // 검색 필드
    DOM.searchInput.addEventListener('input', handleSearchInput);
    DOM.searchClear.addEventListener('click', handleSearchClear);

    // 정렬 선택
    DOM.sortSelect.addEventListener('change', handleSortChange);

    // 내보내기/가져오기
    DOM.exportBtn.addEventListener('click', handleExport);
    DOM.importBtn.addEventListener('click', handleImport);
    DOM.importFile.addEventListener('change', handleFileSelect);

    // 필터 버튼 (이벤트 위임)
    DOM.filterSection.addEventListener('click', (e) => {
        const btn = e.target.closest('.filter-btn');
        if (btn) {
            handleFilterChange(btn.dataset.filter);
        }
    });

    // 카테고리 진행률 클릭 (이벤트 위임)
    DOM.progressDashboard.addEventListener('click', (e) => {
        const item = e.target.closest('.category-progress-item');
        if (item) {
            handleCategoryProgressClick(item.dataset.category);
        }
    });

    // 완료 항목 삭제 버튼
    DOM.clearCompletedBtn.addEventListener('click', handleClearCompleted);

    // 할 일 목록 (이벤트 위임)
    DOM.todoList.addEventListener('click', handleTodoListClick);
    DOM.todoList.addEventListener('keydown', handleTodoListKeydown);

    // 드래그 앤 드롭 이벤트
    DOM.todoList.addEventListener('dragstart', handleDragStart);
    DOM.todoList.addEventListener('dragend', handleDragEnd);
    DOM.todoList.addEventListener('dragover', handleDragOver);
    DOM.todoList.addEventListener('dragleave', handleDragLeave);
    DOM.todoList.addEventListener('drop', handleDrop);

    // 전역 키보드 단축키
    document.addEventListener('keydown', handleGlobalKeydown);
}

/* =====================================================
   앱 초기화
   ===================================================== */

/**
 * 애플리케이션 초기화
 */
function initApp() {
    // localStorage 지원 확인
    if (!isLocalStorageSupported()) {
        showToast('이 브라우저는 데이터 저장을 지원하지 않습니다.', 'error');
    }

    // 테마 적용
    applyTheme(getPreferredTheme());

    // 정렬 설정 로드
    currentSort = loadSortPreference();
    DOM.sortSelect.value = currentSort;
    DOM.dragHint.hidden = currentSort !== 'manual';

    // 데이터 로드
    todos = loadTodos();

    // 초기 UI 렌더링
    updateUI();

    // 이벤트 리스너 등록
    bindEvents();

    // 입력 필드에 포커스
    DOM.todoInput.focus();

    console.log('할 일 관리 앱이 초기화되었습니다.');
}

// DOM 로드 완료 시 앱 초기화
document.addEventListener('DOMContentLoaded', initApp);
