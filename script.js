class HandDrawingApp {
    constructor() {
        this.video = document.getElementById('video');
        this.canvas = document.getElementById('drawingCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.startBtn = document.getElementById('startBtn');
        this.clearBtn = document.getElementById('clearBtn');
        this.saveBtn = document.getElementById('saveBtn');
        this.eraserBtn = document.getElementById('eraserBtn');
        this.undoBtn = document.getElementById('undoBtn');
        this.templatePicker = document.getElementById('templatePicker');
        this.colorPicker = document.getElementById('colorPicker');
        this.brushSize = document.getElementById('brushSize');
        this.sizeValue = document.getElementById('sizeValue');
        this.statusText = document.getElementById('statusText');
        
        this.hands = null;
        this.camera = null;
        this.isDrawing = false;
        this.isErasing = false;
        this.lastPoint = null;
        this.currentColor = '#0000ff';
        this.currentSize = 5;
        this.lastCursorPosition = null;
        this.drawingHistory = [];
        this.currentStroke = null;
        this.currentTemplate = null;
        
        this.init();
    }

    async init() {
        // 设置画布尺寸
        this.setupCanvas();
        
        // 初始化事件监听
        this.setupEventListeners();
        
        // 初始化MediaPipe Hands
        await this.initHandPose();
        
        this.updateStatus('准备就绪，点击"开始摄像头"按钮启动');
    }

    setupCanvas() {
        // 设置画布尺寸与视频相同
        this.canvas.width = 800;
        this.canvas.height = 600;
        
        // 设置画布样式
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.ctx.globalCompositeOperation = 'source-over';
    }

    setupEventListeners() {
        this.startBtn.addEventListener('click', () => this.startCamera());
        this.clearBtn.addEventListener('click', () => this.clearCanvas());
        this.saveBtn.addEventListener('click', () => this.saveCanvas());
        this.eraserBtn.addEventListener('click', () => this.toggleEraser());
        this.undoBtn.addEventListener('click', () => this.undoLastStroke());
        this.templatePicker.addEventListener('change', (e) => {
            this.loadTemplate(e.target.value);
        });
        this.colorPicker.addEventListener('change', (e) => {
            this.currentColor = e.target.value;
            this.isErasing = false;
            this.updateEraserButtonState();
        });
        this.brushSize.addEventListener('input', (e) => {
            this.currentSize = parseInt(e.target.value);
            this.sizeValue.textContent = `${this.currentSize}px`;
        });
        
        // 窗口调整大小时重新设置画布尺寸
        window.addEventListener('resize', () => this.setupCanvas());
    }

    async initHandPose() {
        this.hands = new window.Hands({
            locateFile: (file) => {
                return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
            }
        });

        this.hands.setOptions({
            maxNumHands: 1,
            modelComplexity: 1,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        this.hands.onResults((results) => this.onHandResults(results));
    }

    async startCamera() {
        try {
            this.updateStatus('正在启动摄像头...', true);
            
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: 'user'
                }
            });
            
            this.video.srcObject = stream;
            
            // 等待视频加载完成
            this.video.onloadedmetadata = () => {
                this.setupCanvas();
                this.startHandTracking();
                this.updateStatus('摄像头已启动，请将手放在摄像头前');
            };
            
        } catch (error) {
            console.error('摄像头访问失败:', error);
            this.updateStatus('摄像头访问失败，请检查权限设置');
        }
    }

    startHandTracking() {
        this.camera = new window.Camera(this.video, {
            onFrame: async () => {
                if (this.hands) {
                    await this.hands.send({ image: this.video });
                }
            },
            width: 800,
            height: 600
        });
        
        this.camera.start();
    }

    onHandResults(results) {
        if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
            this.isDrawing = false;
            this.lastPoint = null;
            return;
        }

        const landmarks = results.multiHandLandmarks[0];
        const indexFingerTip = landmarks[8]; // 食指指尖
        
        // 将坐标转换为画布坐标，并调整为镜像（水平翻转）
        const x = (1 - indexFingerTip.x) * this.canvas.width; // 水平镜像
        const y = indexFingerTip.y * this.canvas.height;
        
        // 检查是否开始绘制（食指和拇指接近）
        const thumbTip = landmarks[4];
        const distance = this.calculateDistance(indexFingerTip, thumbTip);
        
        if (distance < 0.05) { // 距离阈值
            if (!this.isDrawing) {
                this.startDrawing(x, y);
            } else {
                this.continueDrawing(x, y);
            }
        } else {
            if (this.isDrawing) {
                this.stopDrawing();
            }
            this.drawCursor(x, y);
        }
    }

    calculateDistance(point1, point2) {
        const dx = point1.x - point2.x;
        const dy = point1.y - point2.y;
        const dz = point1.z - point2.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    startDrawing(x, y) {
        this.isDrawing = true;
        this.lastPoint = { x, y };
        
        this.ctx.beginPath();
        this.ctx.moveTo(x, y);
        this.ctx.strokeStyle = this.currentColor;
        this.ctx.lineWidth = this.currentSize;
    }

    continueDrawing(x, y) {
        if (!this.lastPoint) return;
        
        this.ctx.lineTo(x, y);
        this.ctx.stroke();
        
        this.lastPoint = { x, y };
    }

    stopDrawing() {
        this.isDrawing = false;
        this.lastPoint = null;
        this.ctx.closePath();
    }

    drawCursor(x, y) {
        // 清除之前的游标
        this.clearCursor(x, y);
        
        // 保存当前游标位置
        this.lastCursorPosition = { x, y };
        
        // 绘制新的游标
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.arc(x, y, this.currentSize / 2, 0, 2 * Math.PI);
        this.ctx.fillStyle = this.currentColor;
        this.ctx.fill();
        this.ctx.restore();
    }

    clearCursor(x, y) {
        // 如果有之前的游标位置，清除它
        if (this.lastCursorPosition) {
            const radius = this.currentSize / 2 + 2; // 稍微大一点确保完全清除
            this.ctx.clearRect(
                this.lastCursorPosition.x - radius,
                this.lastCursorPosition.y - radius,
                radius * 2,
                radius * 2
            );
        }
    }

    clearCanvas() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.lastCursorPosition = null;
        this.updateStatus('画布已清除');
    }

    saveCanvas() {
        try {
            // 创建临时链接进行下载
            const link = document.createElement('a');
            link.download = 'hand-drawing-' + new Date().toISOString().replace(/[:.]/g, '-') + '.png';
            link.href = this.canvas.toDataURL('image/png');
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            this.updateStatus('图片已保存');
        } catch (error) {
            console.error('保存图片失败:', error);
            this.updateStatus('保存失败，请重试');
        }
    }

    toggleEraser() {
        this.isErasing = !this.isErasing;
        this.updateEraserButtonState();
        
        if (this.isErasing) {
            this.updateStatus('橡皮擦模式已启用');
            // 橡皮擦模式下使用白色擦除
            this.ctx.globalCompositeOperation = 'destination-out';
        } else {
            this.updateStatus('绘图模式已启用');
            // 恢复正常绘制模式
            this.ctx.globalCompositeOperation = 'source-over';
        }
    }

    updateEraserButtonState() {
        if (this.isErasing) {
            this.eraserBtn.style.background = 'linear-gradient(45deg, #4CAF50, #45a049)';
            this.eraserBtn.style.boxShadow = '0 6px 20px rgba(76, 175, 80, 0.3)';
        } else {
            this.eraserBtn.style.background = 'linear-gradient(45deg, #ff6b6b, #ee5a24)';
            this.eraserBtn.style.boxShadow = '0 4px 15px rgba(0,0,0,0.2)';
        }
    }

    undoLastStroke() {
        if (this.drawingHistory.length === 0) {
            this.updateStatus('没有可撤回的操作');
            return;
        }

        // 清除整个画布
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // 移除最后一个笔画
        this.drawingHistory.pop();
        
        // 重绘所有剩余的笔画
        this.redrawCanvas();
        
        this.updateStatus('已撤回上一个笔画');
    }

    redrawCanvas() {
        // 重绘所有历史笔画
        this.drawingHistory.forEach(stroke => {
            this.ctx.beginPath();
            this.ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
            
            for (let i = 1; i < stroke.points.length; i++) {
                this.ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
            }
            
            this.ctx.strokeStyle = stroke.color;
            this.ctx.lineWidth = stroke.size;
            this.ctx.stroke();
            this.ctx.closePath();
        });
    }

    // 修改startDrawing方法以记录笔画
    startDrawing(x, y) {
        this.isDrawing = true;
        this.lastPoint = { x, y };
        
        this.ctx.beginPath();
        this.ctx.moveTo(x, y);
        
        // 设置绘制样式
        if (this.isErasing) {
            this.ctx.strokeStyle = 'rgba(0,0,0,1)'; // 橡皮擦使用完全不透明
            this.ctx.globalCompositeOperation = 'destination-out';
        } else {
            this.ctx.strokeStyle = this.currentColor;
            this.ctx.globalCompositeOperation = 'source-over';
        }
        
        this.ctx.lineWidth = this.currentSize;
        
        // 开始记录新笔画
        this.currentStroke = {
            points: [{ x, y }],
            color: this.isErasing ? 'eraser' : this.currentColor,
            size: this.currentSize,
            isErasing: this.isErasing
        };
    }

    // 修改continueDrawing方法以记录点
    continueDrawing(x, y) {
        if (!this.lastPoint || !this.currentStroke) return;
        
        this.ctx.lineTo(x, y);
        this.ctx.stroke();
        
        this.lastPoint = { x, y };
        
        // 记录当前点
        this.currentStroke.points.push({ x, y });
    }

    // 修改stopDrawing方法以保存笔画历史
    stopDrawing() {
        if (this.currentStroke && this.currentStroke.points.length > 1) {
            // 只保存有实际绘制的笔画
            this.drawingHistory.push(this.currentStroke);
        }
        
        this.isDrawing = false;
        this.lastPoint = null;
        this.currentStroke = null;
        this.ctx.closePath();
        
        // 恢复正常的合成模式
        if (this.isErasing) {
            this.ctx.globalCompositeOperation = 'destination-out';
        } else {
            this.ctx.globalCompositeOperation = 'source-over';
        }
    }

    // 修改clearCanvas方法以清空历史
    clearCanvas() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.drawingHistory = [];
        this.lastCursorPosition = null;
        this.updateStatus('画布已清除');
    }

    loadTemplate(templateName) {
        if (!templateName) {
            this.currentTemplate = null;
            this.clearCanvas();
            this.updateStatus('已清除模板');
            return;
        }

        this.clearCanvas();
        this.currentTemplate = templateName;
        
        switch (templateName) {
            case 'butterfly':
                this.drawButterflyTemplate();
                break;
            case 'flower':
                this.drawFlowerTemplate();
                break;
            case 'fish':
                this.drawFishTemplate();
                break;
            case 'tree':
                this.drawTreeTemplate();
                break;
            case 'cat':
                this.drawCatTemplate();
                break;
        }
        
        this.updateStatus(`已加载${this.getTemplateName(templateName)}模板，开始填充颜色吧！`);
    }

    getTemplateName(template) {
        const names = {
            'butterfly': '蝴蝶',
            'flower': '花朵',
            'fish': '小鱼',
            'tree': '大树',
            'cat': '小猫'
        };
        return names[template] || template;
    }

    drawButterflyTemplate() {
        this.ctx.save();
        this.ctx.strokeStyle = '#000000';
        this.ctx.lineWidth = 2;
        
        // 蝴蝶身体
        this.ctx.beginPath();
        this.ctx.ellipse(400, 300, 15, 60, 0, 0, Math.PI * 2);
        this.ctx.stroke();
        
        // 蝴蝶翅膀
        this.ctx.beginPath();
        // 左上翅膀
        this.ctx.moveTo(385, 240);
        this.ctx.bezierCurveTo(320, 200, 280, 280, 385, 360);
        // 右上翅膀
        this.ctx.moveTo(415, 240);
        this.ctx.bezierCurveTo(480, 200, 520, 280, 415, 360);
        // 左下翅膀
        this.ctx.moveTo(385, 360);
        this.ctx.bezierCurveTo(320, 400, 280, 320, 385, 240);
        // 右下翅膀
        this.ctx.moveTo(415, 360);
        this.ctx.bezierCurveTo(480, 400, 520, 320, 415, 240);
        this.ctx.stroke();
        
        this.ctx.restore();
    }

    drawFlowerTemplate() {
        this.ctx.save();
        this.ctx.strokeStyle = '#000000';
        this.ctx.lineWidth = 2;
        
        // 花蕊
        this.ctx.beginPath();
        this.ctx.arc(400, 300, 20, 0, Math.PI * 2);
        this.ctx.stroke();
        
        // 花瓣
        const petals = 6;
        const petalLength = 80;
        
        for (let i = 0; i < petals; i++) {
            const angle = (i * Math.PI * 2) / petals;
            const x1 = 400 + Math.cos(angle) * 30;
            const y1 = 300 + Math.sin(angle) * 30;
            const x2 = 400 + Math.cos(angle) * petalLength;
            const y2 = 300 + Math.sin(angle) * petalLength;
            
            this.ctx.beginPath();
            this.ctx.moveTo(x1, y1);
            this.ctx.quadraticCurveTo(
                400 + Math.cos(angle) * petalLength * 0.7,
                300 + Math.sin(angle) * petalLength * 0.7,
                x2, y2
            );
            this.ctx.stroke();
        }
        
        // 花茎
        this.ctx.beginPath();
        this.ctx.moveTo(400, 320);
        this.ctx.lineTo(400, 450);
        this.ctx.stroke();
        
        this.ctx.restore();
    }

    drawFishTemplate() {
        this.ctx.save();
        this.ctx.strokeStyle = '#000000';
        this.ctx.lineWidth = 2;
        
        // 鱼身体
        this.ctx.beginPath();
        this.ctx.ellipse(400, 300, 60, 30, 0, 0, Math.PI * 2);
        this.ctx.stroke();
        
        // 鱼尾
        this.ctx.beginPath();
        this.ctx.moveTo(340, 300);
        this.ctx.lineTo(320, 270);
        this.ctx.lineTo(300, 300);
        this.ctx.lineTo(320, 330);
        this.ctx.closePath();
        this.ctx.stroke();
        
        // 鱼眼
        this.ctx.beginPath();
        this.ctx.arc(430, 290, 8, 0, Math.PI * 2);
        this.ctx.stroke();
        
        // 鱼鳍
        this.ctx.beginPath();
        this.ctx.moveTo(420, 280);
        this.ctx.lineTo(440, 260);
        this.ctx.lineTo(460, 280);
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(420, 320);
        this.ctx.lineTo(440, 340);
        this.ctx.lineTo(460, 320);
        this.ctx.stroke();
        
        this.ctx.restore();
    }

    drawTreeTemplate() {
        this.ctx.save();
        this.ctx.strokeStyle = '#000000';
        this.ctx.lineWidth = 2;
        
        // 树干
        this.ctx.beginPath();
        this.ctx.moveTo(400, 400);
        this.ctx.lineTo(400, 300);
        this.ctx.lineTo(420, 300);
        this.ctx.lineTo(420, 400);
        this.ctx.closePath();
        this.ctx.stroke();
        
        // 树冠
        this.ctx.beginPath();
        this.ctx.moveTo(350, 300);
        this.ctx.bezierCurveTo(380, 200, 440, 200, 470, 300);
        this.ctx.bezierCurveTo(500, 250, 380, 250, 350, 300);
        this.ctx.stroke();
        
        this.ctx.restore();
    }

    drawCatTemplate() {
        this.ctx.save();
        this.ctx.strokeStyle = '#000000';
        this.ctx.lineWidth = 2;
        
        // 猫头
        this.ctx.beginPath();
        this.ctx.arc(400, 280, 50, 0, Math.PI * 2);
        this.ctx.stroke();
        
        // 猫耳朵
        this.ctx.beginPath();
        this.ctx.moveTo(360, 240);
        this.ctx.lineTo(340, 200);
        this.ctx.lineTo(370, 230);
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(440, 240);
        this.ctx.lineTo(460, 200);
        this.ctx.lineTo(430, 230);
        this.ctx.stroke();
        
        // 猫眼睛
        this.ctx.beginPath();
        this.ctx.arc(380, 270, 8, 0, Math.PI * 2);
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.arc(420, 270, 8, 0, Math.PI * 2);
        this.ctx.stroke();
        
        // 猫鼻子
        this.ctx.beginPath();
        this.ctx.moveTo(400, 290);
        this.ctx.lineTo(390, 300);
        this.ctx.lineTo(410, 300);
        this.ctx.closePath();
        this.ctx.stroke();
        
        // 猫嘴
        this.ctx.beginPath();
        this.ctx.moveTo(390, 310);
        this.ctx.quadraticCurveTo(400, 320, 410, 310);
        this.ctx.stroke();
        
        // 猫胡须
        this.ctx.beginPath();
        this.ctx.moveTo(390, 300);
        this.ctx.lineTo(360, 290);
        this.ctx.moveTo(390, 305);
        this.ctx.lineTo(360, 305);
        this.ctx.moveTo(390, 310);
        this.ctx.lineTo(360, 320);
        
        this.ctx.moveTo(410, 300);
        this.ctx.lineTo(440, 290);
        this.ctx.moveTo(410, 305);
        this.ctx.lineTo(440, 305);
        this.ctx.moveTo(410, 310);
        this.ctx.lineTo(440, 320);
        this.ctx.stroke();
        
        this.ctx.restore();
    }

    updateStatus(message, loading = false) {
        if (loading) {
            this.statusText.innerHTML = `${message} <span class="loading"></span>`;
        } else {
            this.statusText.textContent = message;
        }
    }
}

// 当页面加载完成后初始化应用
window.addEventListener('DOMContentLoaded', () => {
    new HandDrawingApp();
});

// 错误处理
window.addEventListener('error', (e) => {
    console.error('应用错误:', e.error);
    document.getElementById('statusText').textContent = '应用发生错误，请刷新页面重试';
});

// 添加触摸设备支持
if ('ontouchstart' in window) {
    document.addEventListener('touchstart', (e) => {
        e.preventDefault();
    }, { passive: false });
}
