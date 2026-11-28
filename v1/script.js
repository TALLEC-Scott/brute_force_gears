class BruteForceGearViz {
    constructor() {
        this.isRunning = false;
        this.currentAttempt = '';
        this.totalAttempts = 0;
        this.target = 'ABC';
        this.charset = 'ABC';
        this.speed = 5;
        this.gears = [];
        this.animationId = null;
        this.startTime = null;
        
        this.initializeElements();
        this.setupEventListeners();
        this.generateGears();
    }
    
    initializeElements() {
        this.targetInput = document.getElementById('target');
        this.charsetSelect = document.getElementById('charset');
        this.speedRange = document.getElementById('speed');
        this.startBtn = document.getElementById('start');
        this.stopBtn = document.getElementById('stop');
        this.resetBtn = document.getElementById('reset');
        
        this.currentAttemptSpan = document.getElementById('current-attempt');
        this.totalAttemptsSpan = document.getElementById('total-attempts');
        this.targetDisplaySpan = document.getElementById('target-display');
        this.statusSpan = document.getElementById('status');
        this.progressFill = document.getElementById('progress-fill');
        this.estimatedTimeSpan = document.getElementById('estimated-time');
        
        this.gearsSvg = document.getElementById('gears');
    }
    
    setupEventListeners() {
        this.startBtn.addEventListener('click', () => this.startAttack());
        this.stopBtn.addEventListener('click', () => this.stopAttack());
        this.resetBtn.addEventListener('click', () => this.resetAttack());
        
        this.targetInput.addEventListener('input', (e) => {
            this.target = e.target.value.toUpperCase();
            this.targetDisplaySpan.textContent = this.target;
            this.generateGears();
        });
        
        this.charsetSelect.addEventListener('change', (e) => {
            this.charset = e.target.value;
        });
        
        this.speedRange.addEventListener('input', (e) => {
            this.speed = parseInt(e.target.value);
        });
    }
    
    generateGears() {
        this.gearsSvg.innerHTML = '';
        this.gears = [];
        
        const gearCount = Math.max(1, this.target.length);
        const gearSize = 50;
        // Proper gear spacing to allow teeth to mesh - gears should touch at their outer radius
        const spacing = gearSize * 1.8; // Slight overlap for meshing
        const startX = (800 - (gearCount - 1) * spacing) / 2;
        
        for (let i = 0; i < gearCount; i++) {
            const x = startX + i * spacing;
            const y = 200;
            const gear = this.createGear(x, y, gearSize, i);
            this.gears.push(gear);
            this.gearsSvg.appendChild(gear.element);
            
            // Add character labels
            const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            label.setAttribute('x', x);
            label.setAttribute('y', y + gearSize + 30);
            label.setAttribute('text-anchor', 'middle');
            label.setAttribute('fill', 'white');
            label.setAttribute('font-size', '18');
            label.setAttribute('font-weight', 'bold');
            label.textContent = this.target[i] || '?';
            label.id = `label-${i}`;
            this.gearsSvg.appendChild(label);
        }
    }
    
    createGear(x, y, radius, index) {
        const teeth = 12;
        const innerRadius = radius * 0.6;
        const toothHeight = radius * 0.3;
        const outerRadius = radius + toothHeight;
        
        // Main container group
        const gearGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        gearGroup.setAttribute('transform', `translate(${x}, ${y})`);
        
        // Rotating gear body group
        const gearBodyGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        gearBodyGroup.setAttribute('class', 'gear-body');
        
        // Create gear teeth
        const gearPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        let pathData = '';
        
        for (let i = 0; i < teeth; i++) {
            const angle1 = (i * 2 * Math.PI) / teeth;
            const angle2 = ((i + 0.3) * 2 * Math.PI) / teeth;
            const angle3 = ((i + 0.7) * 2 * Math.PI) / teeth;
            const angle4 = ((i + 1) * 2 * Math.PI) / teeth;
            
            const x1 = Math.cos(angle1) * innerRadius;
            const y1 = Math.sin(angle1) * innerRadius;
            const x2 = Math.cos(angle2) * innerRadius;
            const y2 = Math.sin(angle2) * innerRadius;
            const x3 = Math.cos(angle2) * outerRadius;
            const y3 = Math.sin(angle2) * outerRadius;
            const x4 = Math.cos(angle3) * outerRadius;
            const y4 = Math.sin(angle3) * outerRadius;
            const x5 = Math.cos(angle3) * innerRadius;
            const y5 = Math.sin(angle3) * innerRadius;
            const x6 = Math.cos(angle4) * innerRadius;
            const y6 = Math.sin(angle4) * innerRadius;
            
            if (i === 0) {
                pathData += `M ${x1} ${y1}`;
            }
            pathData += ` L ${x2} ${y2} L ${x3} ${y3} L ${x4} ${y4} L ${x5} ${y5} L ${x6} ${y6}`;
        }
        pathData += ' Z';
        
        gearPath.setAttribute('d', pathData);
        gearPath.setAttribute('class', 'gear-tooth');
        gearBodyGroup.appendChild(gearPath);
        
        // Create center circle
        const centerCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        centerCircle.setAttribute('cx', '0');
        centerCircle.setAttribute('cy', '0');
        centerCircle.setAttribute('r', innerRadius * 0.3);
        centerCircle.setAttribute('class', 'gear-center');
        gearBodyGroup.appendChild(centerCircle);
        
        gearGroup.appendChild(gearBodyGroup);
        
        // Add current character display
        const charText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        charText.setAttribute('x', '0');
        charText.setAttribute('y', '6');
        charText.setAttribute('text-anchor', 'middle');
        charText.setAttribute('fill', 'white');
        charText.setAttribute('font-size', '16');
        charText.setAttribute('font-weight', 'bold');
        charText.textContent = this.charset[0] || 'A';
        charText.id = `char-${index}`;
        gearGroup.appendChild(charText);
        
        return {
            element: gearGroup,
            bodyElement: gearBodyGroup,
            rotation: 0,
            currentCharIndex: 0,
            index: index
        };
    }
    
    startAttack() {
        if (this.isRunning) return;
        
        this.isRunning = true;
        this.startTime = Date.now();
        this.statusSpan.textContent = 'Running';
        this.statusSpan.style.color = '#ffc107';
        
        this.startBtn.disabled = true;
        this.stopBtn.disabled = false;
        
        this.bruteForceLoop();
    }
    
    stopAttack() {
        this.isRunning = false;
        this.statusSpan.textContent = 'Stopped';
        this.statusSpan.style.color = '#dc3545';
        
        this.startBtn.disabled = false;
        this.stopBtn.disabled = true;
        
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
    }
    
    resetAttack() {
        this.stopAttack();
        this.totalAttempts = 0;
        this.currentAttempt = '';
        
        this.totalAttemptsSpan.textContent = '0';
        this.currentAttemptSpan.textContent = '---';
        this.progressFill.style.width = '0%';
        this.estimatedTimeSpan.textContent = '---';
        this.statusSpan.textContent = 'Ready';
        this.statusSpan.style.color = '#28a745';
        
        // Reset gears
        this.gears.forEach((gear, index) => {
            gear.rotation = 0;
            gear.currentCharIndex = 0;
            const spacing = 50 * 1.8;
            const startX = (800 - (this.gears.length - 1) * spacing) / 2;
            gear.element.setAttribute('transform', `translate(${startX + index * spacing}, 200)`);
            gear.bodyElement.setAttribute('transform', `rotate(0)`);
            document.getElementById(`char-${index}`).textContent = this.charset[0] || 'A';
        });
    }
    
    bruteForceLoop() {
        if (!this.isRunning) return;
        
        const attempt = this.generateNextAttempt();
        this.currentAttempt = attempt;
        this.totalAttempts++;
        
        this.updateDisplay();
        this.rotateGears();
        
        if (attempt === this.target) {
            this.statusSpan.textContent = 'SUCCESS!';
            this.statusSpan.style.color = '#28a745';
            this.isRunning = false;
            this.startBtn.disabled = false;
            this.stopBtn.disabled = true;
            return;
        }
        
        const delay = Math.max(10, 1000 / this.speed);
        setTimeout(() => {
            this.animationId = requestAnimationFrame(() => this.bruteForceLoop());
        }, delay);
    }
    
    generateNextAttempt() {
        const targetLength = this.target.length;
        const base = this.charset.length;
        
        let attempt = '';
        let temp = this.totalAttempts;
        
        for (let i = 0; i < targetLength; i++) {
            attempt = this.charset[temp % base] + attempt;
            temp = Math.floor(temp / base);
        }
        
        return attempt.padStart(targetLength, this.charset[0]);
    }
    
    rotateGears() {
        const gearSize = 50;
        const spacing = gearSize * 1.8;
        const startX = (800 - (this.gears.length - 1) * spacing) / 2;
        const y = 200;
        
        this.gears.forEach((gear, index) => {
            const char = this.currentAttempt[index] || this.charset[0];
            const charIndex = this.charset.indexOf(char);
            
            // Calculate gear rotation based on character position and gear ratios
            const charsetLength = this.charset.length;
            const degreesPerStep = 360 / charsetLength; // Each character position = one step
            
            // For proper gear meshing: rightmost gear (index 0) rotates fastest
            // Each subsequent gear rotates slower by charset.length factor
            let gearPosition;
            if (index === 0) {
                // First gear: direct character position
                gearPosition = charIndex;
            } else {
                // Higher gears: based on how many full rotations the previous gear made
                const prevGearRotations = Math.floor(this.totalAttempts / Math.pow(charsetLength, index));
                gearPosition = prevGearRotations % charsetLength;
            }
            
            const rotationDirection = index % 2 === 0 ? 1 : -1;
            const targetRotation = gearPosition * degreesPerStep * rotationDirection;
            
            // Smooth rotation towards target
            if (this.isRunning) {
                const rotationDiff = targetRotation - gear.rotation;
                let normalizedDiff = rotationDiff;
                
                // Handle wraparound for smooth rotation
                if (Math.abs(rotationDiff) > 180) {
                    if (rotationDiff > 0) {
                        normalizedDiff = rotationDiff - 360;
                    } else {
                        normalizedDiff = rotationDiff + 360;
                    }
                }
                
                // Smooth animation - move a portion of the way each frame
                const animationSpeed = 0.2; // Adjust this to control rotation speed
                gear.rotation += normalizedDiff * animationSpeed;
                
                // Normalize rotation to 0-360 range
                gear.rotation = gear.rotation % 360;
                if (gear.rotation < 0) gear.rotation += 360;
            }
            
            if (charIndex !== gear.currentCharIndex) {
                gear.currentCharIndex = charIndex;
                document.getElementById(`char-${index}`).textContent = char;
            }
            
            const x = startX + index * spacing;
            gear.element.setAttribute('transform', `translate(${x}, ${y})`);
            gear.bodyElement.setAttribute('transform', `rotate(${gear.rotation})`);
        });
    }
    
    updateDisplay() {
        this.currentAttemptSpan.textContent = this.currentAttempt;
        this.totalAttemptsSpan.textContent = this.totalAttempts.toLocaleString();
        
        // Calculate progress
        const totalPossible = Math.pow(this.charset.length, this.target.length);
        const progress = (this.totalAttempts / totalPossible) * 100;
        this.progressFill.style.width = `${Math.min(progress, 100)}%`;
        
        // Calculate estimated time
        if (this.totalAttempts > 10 && this.startTime) {
            const elapsed = Date.now() - this.startTime;
            const rate = this.totalAttempts / elapsed; // attempts per ms
            const remaining = totalPossible - this.totalAttempts;
            const estimatedMs = remaining / rate;
            
            if (estimatedMs < 60000) {
                this.estimatedTimeSpan.textContent = `${Math.round(estimatedMs / 1000)}s`;
            } else if (estimatedMs < 3600000) {
                this.estimatedTimeSpan.textContent = `${Math.round(estimatedMs / 60000)}m`;
            } else {
                this.estimatedTimeSpan.textContent = `${Math.round(estimatedMs / 3600000)}h`;
            }
        }
    }
}

// Initialize the visualization when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new BruteForceGearViz();
});