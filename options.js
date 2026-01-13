// 飞书AI总结助手 - 配置页脚本

// DOM 元素
const form = document.getElementById('options-form');
const resetBtn = document.getElementById('reset-btn');
const messageEl = document.getElementById('message');

// 配置项映射
const configMap = {
    'feishu-app-id': 'feishu_app_id',
    'feishu-app-secret': 'feishu_app_secret',
    'llm-base-url': 'llm_base_url',
    'llm-model': 'llm_model',
    'llm-api-key': 'llm_api_key'
};

// 页面加载时读取配置
document.addEventListener('DOMContentLoaded', loadConfig);

// 保存配置
form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const config = {};
    for (const [inputId, storageKey] of Object.entries(configMap)) {
        const input = document.getElementById(inputId);
        config[storageKey] = input.value.trim();
    }

    try {
        await chrome.storage.local.set(config);
        showMessage('配置已保存', 'success');
    } catch (error) {
        showMessage('保存失败: ' + error.message, 'error');
    }
});

// 重置配置
resetBtn.addEventListener('click', async () => {
    if (!confirm('确定要清空所有配置吗？')) return;

    try {
        await chrome.storage.local.clear();
        // 清空表单
        for (const inputId of Object.keys(configMap)) {
            document.getElementById(inputId).value = '';
        }
        showMessage('配置已重置', 'success');
    } catch (error) {
        showMessage('重置失败: ' + error.message, 'error');
    }
});

// 加载配置
async function loadConfig() {
    try {
        const config = await chrome.storage.local.get(Object.values(configMap));

        for (const [inputId, storageKey] of Object.entries(configMap)) {
            const input = document.getElementById(inputId);
            if (config[storageKey]) {
                input.value = config[storageKey];
            }
        }
    } catch (error) {
        showMessage('加载配置失败: ' + error.message, 'error');
    }
}

// 显示提示消息
function showMessage(text, type = 'info') {
    messageEl.textContent = text;
    messageEl.className = `message-toast ${type}`;
    messageEl.classList.remove('hidden');

    setTimeout(() => {
        messageEl.classList.add('hidden');
    }, 3000);
}
