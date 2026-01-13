// 飞书AI总结助手 - 侧边栏脚本

// 全局状态
const state = {
    docContent: null,
    docToken: null,
    docType: null,
    chatHistory: [],
    currentRequestId: null,
    overviewGenerated: false,
    markmapInstance: null
};

// DOM 元素
const elements = {};

// 初始化
document.addEventListener('DOMContentLoaded', async () => {
    initElements();
    initEventListeners();
    await checkPageAndLoadDoc();
});

// 初始化DOM元素引用
function initElements() {
    elements.status = document.getElementById('status');
    elements.chatMessages = document.getElementById('chat-messages');
    elements.chatInput = document.getElementById('chat-input');
    elements.sendBtn = document.getElementById('send-btn');
    elements.overviewContent = document.getElementById('overview-content');
    elements.deepReadBtn = document.getElementById('deep-read-btn');
    elements.deepReadContent = document.getElementById('deep-read-content');
    elements.mindmapBtn = document.getElementById('mindmap-btn');
    elements.mindmapMdContent = document.getElementById('mindmap-md-content');
    elements.markmapSvg = document.getElementById('markmap-svg');
    elements.configNotice = document.getElementById('config-notice');
    elements.openOptions = document.getElementById('open-options');
}

// 初始化事件监听
function initEventListeners() {
    // 主Tab切换
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => switchMainTab(btn.dataset.tab));
    });

    // 子Tab切换
    document.querySelectorAll('.sub-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => switchSubTab(btn.dataset.subtab));
    });

    // 发送消息
    elements.sendBtn.addEventListener('click', sendMessage);
    elements.chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    // 精读按钮
    elements.deepReadBtn.addEventListener('click', generateDeepRead);

    // 思维导图按钮
    elements.mindmapBtn.addEventListener('click', generateMindmap);

    // 打开配置页面
    elements.openOptions.addEventListener('click', (e) => {
        e.preventDefault();
        chrome.runtime.openOptionsPage();
    });

    // 监听流式响应
    chrome.runtime.onMessage.addListener(handleStreamMessage);
}

// 检查页面并加载文档
async function checkPageAndLoadDoc() {
    setStatus('正在识别页面平台...', 'loading');

    const response = await chrome.runtime.sendMessage({ action: 'checkPagePlatform' });
    const { url, title } = response;

    // 实例化适配器并查找匹配项
    const adapters = [new FeishuAdapter(url, title), new GenericAdapter(url, title)];
    const adapter = adapters.find(a => a.matches(url));

    if (!adapter) {
        setStatus('不支持的页面类型', 'error');
        return;
    }

    const metadata = adapter.getMetadata();
    setStatus(`已识别平台: ${metadata.platform}，正在获取内容...`, 'loading');

    // 如果是通用适配器，显式调用 background 进行内容脚本提取
    let docResponse;
    if (adapter.name === 'generic') {
        docResponse = await chrome.runtime.sendMessage({ action: 'extractGenericContent' });
    } else {
        // 其他适配器（如飞书）可能内部处理
        docResponse = await adapter.getContent();
    }

    if (!docResponse || !docResponse.success) {
        const error = docResponse?.error || '无法加载内容';
        setStatus(error, 'error');
        if (error.includes('配置')) {
            elements.configNotice.classList.remove('hidden');
        }
        return;
    }

    state.docContent = docResponse.content;
    state.docType = metadata.docType || 'generic';
    setStatus(`已成功加载内容 (${metadata.platform})`, 'success');

    // 初始化聊天历史
    state.chatHistory = [{
        role: 'system',
        content: `你是一个专业的文档分析助手。以下是用户正在阅读的内容（来自 ${metadata.platform}），请基于此内容回答用户的问题：\n\n${state.docContent}`
    }];
}

// 切换主Tab
function switchMainTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.toggle('active', content.id === `${tabName}-tab`);
    });

    // 切换到总结Tab时自动生成概要
    if (tabName === 'summary' && !state.overviewGenerated && state.docContent) {
        generateOverview();
    }
}

// 切换子Tab
function switchSubTab(subtabName) {
    document.querySelectorAll('.sub-tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.subtab === subtabName);
    });
    document.querySelectorAll('.subtab-content').forEach(content => {
        content.classList.toggle('active', content.id === `${subtabName}-subtab`);
    });
}

// 设置状态
function setStatus(message, type = 'info') {
    elements.status.textContent = message;
    elements.status.className = `status ${type}`;
}

// 发送聊天消息
async function sendMessage() {
    const content = elements.chatInput.value.trim();
    if (!content || !state.docContent) return;

    elements.chatInput.value = '';

    // 添加用户消息
    addChatMessage('user', content);
    state.chatHistory.push({ role: 'user', content });

    // 创建AI消息占位
    const aiMessageEl = addChatMessage('assistant', '');

    // 发送流式请求
    state.currentRequestId = generateRequestId();
    aiMessageEl.dataset.requestId = state.currentRequestId;

    await chrome.runtime.sendMessage({
        action: 'streamChat',
        requestId: state.currentRequestId,
        messages: state.chatHistory
    });
}

// 添加聊天消息
function addChatMessage(role, content) {
    const messageEl = document.createElement('div');
    messageEl.className = `message ${role}`;

    const bubbleEl = document.createElement('div');
    bubbleEl.className = 'bubble';
    bubbleEl.innerHTML = role === 'user' ? escapeHtml(content) : renderMarkdown(content);

    messageEl.appendChild(bubbleEl);
    elements.chatMessages.appendChild(messageEl);
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;

    return messageEl;
}

// 生成概要
async function generateOverview() {
    if (!state.docContent) return;

    state.overviewGenerated = true;
    elements.overviewContent.innerHTML = '<p class="loading">正在生成概要...</p>';

    const requestId = generateRequestId();
    elements.overviewContent.dataset.requestId = requestId;
    elements.overviewContent.dataset.target = 'overview';
    elements.overviewContent.innerHTML = '';

    await chrome.runtime.sendMessage({
        action: 'streamChat',
        requestId: requestId,
        messages: [
            { role: 'system', content: '你是一个专业的文档分析助手，擅长总结和分析文档内容。请严格基于用户提供的文档内容进行分析。' },
            { role: 'user', content: `以下是需要分析的文档内容：\n\n${state.docContent}\n\n${summaryPrompt}` }
        ]
    });
}

// 生成精读
async function generateDeepRead() {
    if (!state.docContent) return;

    elements.deepReadBtn.disabled = true;
    elements.deepReadContent.innerHTML = '<p class="loading">正在进行深度分析...</p>';

    const requestId = generateRequestId();
    elements.deepReadContent.dataset.requestId = requestId;
    elements.deepReadContent.dataset.target = 'deepread';
    elements.deepReadContent.innerHTML = '';

    await chrome.runtime.sendMessage({
        action: 'streamChat',
        requestId: requestId,
        messages: [
            { role: 'system', content: '你是一个专业的文档分析助手，擅长深度分析文档内容。请严格基于用户提供的文档内容进行分析。' },
            { role: 'user', content: `以下是需要分析的文档内容：\n\n${state.docContent}\n\n${finePrompt}` }
        ]
    });
}

// 生成思维导图
async function generateMindmap() {
    if (!state.docContent) return;

    elements.mindmapBtn.disabled = true;
    elements.mindmapMdContent.innerHTML = '';
    elements.mindmapMdContent.dataset.mdBuffer = '';

    const requestId = generateRequestId();
    elements.mindmapMdContent.dataset.requestId = requestId;
    elements.mindmapMdContent.dataset.target = 'mindmap';

    await chrome.runtime.sendMessage({
        action: 'streamChat',
        requestId: requestId,
        messages: [
            { role: 'system', content: '你是一个专业的文档分析助手，擅长将文档内容转换为结构化的思维导图。请使用Markdown格式输出，必须以#开头的标题结构呈现。' },
            { role: 'user', content: `以下是需要分析的文档内容：\n\n${state.docContent}\n\n${mindmapPrompt}` }
        ]
    });
}

// 处理流式消息
function handleStreamMessage(message) {
    if (message.action === 'streamChunk') {
        handleStreamChunk(message.requestId, message.content);
    } else if (message.action === 'streamEnd') {
        handleStreamEnd(message.requestId);
    } else if (message.action === 'streamError') {
        handleStreamError(message.requestId, message.error);
    }
}

// 处理流式数据块
function handleStreamChunk(requestId, content) {
    // 聊天消息
    const chatMessage = document.querySelector(`.message[data-request-id="${requestId}"] .bubble`);
    if (chatMessage) {
        const currentText = chatMessage.dataset.rawText || '';
        const newText = currentText + content;
        chatMessage.dataset.rawText = newText;
        chatMessage.innerHTML = renderMarkdown(newText);
        elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
        return;
    }

    // 概要
    if (elements.overviewContent.dataset.requestId === requestId) {
        const currentText = elements.overviewContent.dataset.rawText || '';
        const newText = currentText + content;
        elements.overviewContent.dataset.rawText = newText;
        elements.overviewContent.innerHTML = renderMarkdown(newText);
        return;
    }

    // 精读
    if (elements.deepReadContent.dataset.requestId === requestId) {
        const currentText = elements.deepReadContent.dataset.rawText || '';
        const newText = currentText + content;
        elements.deepReadContent.dataset.rawText = newText;
        elements.deepReadContent.innerHTML = renderMarkdown(newText);
        return;
    }

    // 思维导图
    if (elements.mindmapMdContent.dataset.requestId === requestId) {
        const currentMd = elements.mindmapMdContent.dataset.mdBuffer || '';
        const newMd = currentMd + content;
        elements.mindmapMdContent.dataset.mdBuffer = newMd;
        elements.mindmapMdContent.textContent = newMd;

        // 实时更新Markmap
        updateMarkmap(newMd);
    }
}

// 处理流式结束
function handleStreamEnd(requestId) {
    // 保存聊天历史
    const chatMessage = document.querySelector(`.message[data-request-id="${requestId}"] .bubble`);
    if (chatMessage && chatMessage.dataset.rawText) {
        state.chatHistory.push({ role: 'assistant', content: chatMessage.dataset.rawText });
    }

    // 重新启用按钮
    elements.deepReadBtn.disabled = false;
    elements.mindmapBtn.disabled = false;
}

// 处理流式错误
function handleStreamError(requestId, error) {
    const chatMessage = document.querySelector(`.message[data-request-id="${requestId}"] .bubble`);
    if (chatMessage) {
        chatMessage.innerHTML = `<span class="error">错误: ${escapeHtml(error)}</span>`;
        return;
    }

    if (elements.overviewContent.dataset.requestId === requestId) {
        elements.overviewContent.innerHTML = `<span class="error">错误: ${escapeHtml(error)}</span>`;
        return;
    }

    if (elements.deepReadContent.dataset.requestId === requestId) {
        elements.deepReadContent.innerHTML = `<span class="error">错误: ${escapeHtml(error)}</span>`;
        elements.deepReadBtn.disabled = false;
        return;
    }

    if (elements.mindmapMdContent.dataset.requestId === requestId) {
        elements.mindmapMdContent.innerHTML = `<span class="error">错误: ${escapeHtml(error)}</span>`;
        elements.mindmapBtn.disabled = false;
    }
}

// 更新Markmap
function updateMarkmap(markdown) {
    try {
        // 检查 markmap 库是否正确加载
        if (!window.markmap) {
            console.error('Markmap library not loaded');
            return;
        }

        const { Transformer, Markmap } = window.markmap;

        if (!Transformer || !Markmap) {
            console.error('Markmap Transformer or Markmap class not found');
            return;
        }

        if (!state.markmapInstance) {
            state.markmapInstance = Markmap.create(elements.markmapSvg);
        }

        const transformer = new Transformer();
        const { root } = transformer.transform(markdown);
        state.markmapInstance.setData(root);
        state.markmapInstance.fit();
    } catch (e) {
        console.error('Markmap rendering error:', e);
    }
}

// 渲染Markdown
function renderMarkdown(text) {
    if (!text) return '';
    try {
        return marked.parse(text);
    } catch (e) {
        return escapeHtml(text);
    }
}

// HTML转义
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 生成请求ID
function generateRequestId() {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}
