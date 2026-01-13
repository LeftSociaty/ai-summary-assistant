// 飞书AI总结助手 - 后台服务脚本

// Token 缓存
let tokenCache = {
    accessToken: null,
    expiresAt: 0
};

// 监听扩展图标点击
chrome.action.onClicked.addListener(async (tab) => {
    // 允许在所有页面打开侧边栏
    await chrome.sidePanel.open({ tabId: tab.id });
});

// 设置侧边栏行为
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });

// 监听来自侧边栏的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getFeishuToken') {
        getFeishuAccessToken().then(sendResponse);
        return true;
    }

    if (request.action === 'getDocContent') {
        getDocContent(request.docToken, request.docType).then(sendResponse);
        return true;
    }

    if (request.action === 'streamChat') {
        handleStreamChat(request, sender.tab?.id);
        sendResponse({ started: true });
        return true;
    }

    if (request.action === 'checkPagePlatform') {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = tabs[0];
            const url = tab?.url || '';
            const isFeishu = url.includes('feishu.cn');
            sendResponse({ isFeishu, url, title: tab?.title });
        });
        return true;
    }

    if (request.action === 'extractGenericContent') {
        chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
            const tab = tabs[0];
            try {
                const response = await chrome.tabs.sendMessage(tab.id, { action: 'extractPageContent' });
                sendResponse(response);
            } catch (error) {
                sendResponse({ success: false, error: '无法从页面提取内容，请刷新页面后再试。' });
            }
        });
        return true;
    }
});

// 获取飞书 Access Token
async function getFeishuAccessToken() {
    // 检查缓存
    if (tokenCache.accessToken && Date.now() < tokenCache.expiresAt) {
        return { success: true, token: tokenCache.accessToken };
    }

    try {
        // 从存储获取配置
        const config = await chrome.storage.local.get(['feishu_app_id', 'feishu_app_secret']);

        if (!config.feishu_app_id || !config.feishu_app_secret) {
            return { success: false, error: '请先在配置页面设置飞书 App ID 和 App Secret' };
        }

        // 请求 token
        const response = await fetch('https://open.feishu.cn/open-apis/auth/v3/app_access_token/internal', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                app_id: config.feishu_app_id,
                app_secret: config.feishu_app_secret
            })
        });

        const data = await response.json();

        if (data.code !== 0) {
            return { success: false, error: `飞书鉴权失败: ${data.msg}` };
        }

        // 缓存 token (提前5分钟过期)
        tokenCache.accessToken = data.tenant_access_token;
        tokenCache.expiresAt = Date.now() + (data.expire - 300) * 1000;

        return { success: true, token: data.tenant_access_token };
    } catch (error) {
        return { success: false, error: `网络错误: ${error.message}` };
    }
}

// 获取文档内容
async function getDocContent(docToken, docType) {
    try {
        const tokenResult = await getFeishuAccessToken();
        if (!tokenResult.success) {
            return tokenResult;
        }

        let apiUrl;
        if (docType === 'wiki') {
            // 先获取 wiki 节点信息，再获取实际文档
            const wikiResponse = await fetch(
                `https://open.feishu.cn/open-apis/wiki/v2/spaces/get_node?token=${docToken}`,
                {
                    headers: {
                        'Authorization': `Bearer ${tokenResult.token}`
                    }
                }
            );
            const wikiData = await wikiResponse.json();
            if (wikiData.code !== 0) {
                return { success: false, error: `获取Wiki节点失败: ${wikiData.msg}` };
            }
            // 获取实际的文档 token
            const objToken = wikiData.data.node.obj_token;
            apiUrl = `https://open.feishu.cn/open-apis/docx/v1/documents/${objToken}/raw_content`;
        } else {
            apiUrl = `https://open.feishu.cn/open-apis/docx/v1/documents/${docToken}/raw_content`;
        }

        const response = await fetch(apiUrl, {
            headers: {
                'Authorization': `Bearer ${tokenResult.token}`
            }
        });

        const data = await response.json();

        if (data.code !== 0) {
            return { success: false, error: `获取文档失败: ${data.msg}` };
        }

        return { success: true, content: data.data.content };
    } catch (error) {
        return { success: false, error: `网络错误: ${error.message}` };
    }
}

// 处理流式聊天请求
async function handleStreamChat(request, tabId) {
    try {
        const config = await chrome.storage.local.get(['llm_base_url', 'llm_model', 'llm_api_key']);

        if (!config.llm_api_key) {
            chrome.runtime.sendMessage({
                action: 'streamError',
                requestId: request.requestId,
                error: '请先在配置页面设置 LLM API Key'
            });
            return;
        }

        const baseUrl = config.llm_base_url || 'https://api.openai.com/v1';
        const model = config.llm_model || 'gpt-3.5-turbo';

        const response = await fetch(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${config.llm_api_key}`
            },
            body: JSON.stringify({
                model: model,
                messages: request.messages,
                stream: true
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            chrome.runtime.sendMessage({
                action: 'streamError',
                requestId: request.requestId,
                error: `API请求失败: ${response.status} - ${errorText}`
            });
            return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
            const { done, value } = await reader.read();

            if (done) {
                chrome.runtime.sendMessage({
                    action: 'streamEnd',
                    requestId: request.requestId
                });
                break;
            }

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    const data = line.slice(6).trim();
                    if (data === '[DONE]') continue;

                    try {
                        const parsed = JSON.parse(data);
                        const content = parsed.choices?.[0]?.delta?.content;
                        if (content) {
                            chrome.runtime.sendMessage({
                                action: 'streamChunk',
                                requestId: request.requestId,
                                content: content
                            });
                        }
                    } catch (e) {
                        // 忽略解析错误
                    }
                }
            }
        }
    } catch (error) {
        chrome.runtime.sendMessage({
            action: 'streamError',
            requestId: request.requestId,
            error: `流式请求错误: ${error.message}`
        });
    }
}
