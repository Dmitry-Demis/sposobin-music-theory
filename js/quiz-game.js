// Quiz Game Engine - Interactive learning game with achievements

class QuizGame {
    constructor(containerId, questions, options = {}) {
        this.containerId = containerId;
        this.allQuestions = questions;
        this.questions = this.shuffleArray([...questions]); // Shuffle questions
        this.currentQuestion = 0;
        this.score = 0;
        this.totalQuestions = questions.length;
        this.achievements = [];
        this.options = {
            pointsPerCorrect: options.pointsPerCorrect || 10,
            showFeedback: options.showFeedback !== false,
            ...options
        };
        
        this.init();
    }

    // Fisher-Yates shuffle algorithm
    shuffleArray(array) {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    }

    init() {
        const container = document.getElementById(this.containerId);
        if (!container) {
            console.error('Quiz container not found:', this.containerId);
            return;
        }

        container.innerHTML = this.renderQuiz();
        this.attachEventListeners();
    }

    renderQuiz() {
        return `
            <div class="quiz-game">
                <div class="quiz-header">
                    <div class="quiz-progress">
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: 0%"></div>
                        </div>
                        <div class="progress-text">Вопрос <span class="current-q">1</span> из ${this.totalQuestions}</div>
                    </div>
                    <div class="quiz-score">
                        <span class="score-icon">⭐</span>
                        <span class="score-value">0</span> очков
                    </div>
                </div>

                <div class="quiz-body">
                    <div class="quiz-question">
                        ${this.renderQuestion(0)}
                    </div>
                </div>

                <div class="quiz-achievements" style="display: none;">
                    <h3>🏆 Достижения</h3>
                    <div class="achievements-list"></div>
                </div>

                <div class="quiz-result" style="display: none;">
                    <div class="result-content">
                        <div class="result-icon">🎉</div>
                        <h3 class="result-title">Отличная работа!</h3>
                        <div class="result-score">
                            <span class="final-score">0</span> / <span class="max-score">${this.totalQuestions * this.options.pointsPerCorrect}</span> очков
                        </div>
                        <div class="result-percentage">0%</div>
                        <div class="result-achievements"></div>
                        <button class="btn-restart">🔄 Пройти заново</button>
                    </div>
                </div>
            </div>
        `;
    }

    renderQuestion(index) {
        const q = this.questions[index];
        
        // Shuffle answers while keeping track of correct answer
        const shuffledAnswers = q.answers.map((answer, i) => ({ answer, originalIndex: i }));
        const shuffled = this.shuffleArray(shuffledAnswers);
        const newCorrectIndex = shuffled.findIndex(item => item.originalIndex === q.correct);
        
        // Store shuffled correct index
        this.questions[index].shuffledCorrect = newCorrectIndex;
        
        const answersHtml = shuffled.map((item, i) => `
            <button class="quiz-answer" data-index="${i}">
                <span class="answer-letter">${String.fromCharCode(65 + i)}</span>
                <span class="answer-text">${item.answer}</span>
            </button>
        `).join('');

        let visualContent = '';
        if (q.visual) {
            visualContent = `
                <div class="question-visual">
                    ${q.visual}
                </div>
            `;
        }

        return `
            <h3 class="question-text">${q.question}</h3>
            ${visualContent}
            <div class="quiz-answers">
                ${answersHtml}
            </div>
            <div class="quiz-feedback" style="display: none;"></div>
        `;
    }

    attachEventListeners() {
        const container = document.getElementById(this.containerId);
        
        container.addEventListener('click', (e) => {
            if (e.target.closest('.quiz-answer')) {
                this.handleAnswer(e.target.closest('.quiz-answer'));
            } else if (e.target.closest('.btn-restart')) {
                this.restart();
            }
        });
    }

    handleAnswer(button) {
        if (button.classList.contains('selected')) return;

        const answerIndex = parseInt(button.dataset.index);
        const question = this.questions[this.currentQuestion];
        const correctIndex = question.shuffledCorrect !== undefined ? question.shuffledCorrect : question.correct;
        const isCorrect = answerIndex === correctIndex;

        // Mark answer
        button.classList.add('selected');
        button.classList.add(isCorrect ? 'correct' : 'incorrect');

        // Disable all answers
        const allAnswers = document.querySelectorAll('.quiz-answer');
        allAnswers.forEach(btn => btn.style.pointerEvents = 'none');

        // Show correct answer if wrong
        if (!isCorrect) {
            allAnswers[correctIndex].classList.add('correct');
        }

        // Update score
        if (isCorrect) {
            this.score += this.options.pointsPerCorrect;
            this.updateScore();
            this.checkAchievements();
        }

        // Show feedback
        if (this.options.showFeedback) {
            this.showFeedback(isCorrect, question.explanation);
        }

        // Next question or finish
        setTimeout(() => {
            if (this.currentQuestion < this.totalQuestions - 1) {
                this.nextQuestion();
            } else {
                this.showResults();
            }
        }, 2500);
    }

    showFeedback(isCorrect, explanation) {
        const feedback = document.querySelector('.quiz-feedback');
        feedback.style.display = 'block';
        feedback.className = 'quiz-feedback ' + (isCorrect ? 'correct' : 'incorrect');
        feedback.innerHTML = `
            <div class="feedback-icon">${isCorrect ? '✅' : '❌'}</div>
            <div class="feedback-text">
                <strong>${isCorrect ? 'Правильно!' : 'Неправильно'}</strong>
                ${explanation ? `<p>${explanation}</p>` : ''}
            </div>
        `;
    }

    nextQuestion() {
        this.currentQuestion++;
        const progress = (this.currentQuestion / this.totalQuestions) * 100;
        
        document.querySelector('.progress-fill').style.width = progress + '%';
        document.querySelector('.current-q').textContent = this.currentQuestion + 1;
        document.querySelector('.quiz-question').innerHTML = this.renderQuestion(this.currentQuestion);
    }

    updateScore() {
        document.querySelector('.score-value').textContent = this.score;
    }

    checkAchievements() {
        const newAchievements = [];

        // Perfect start
        if (this.currentQuestion === 0 && this.score > 0) {
            newAchievements.push({ icon: '🎯', title: 'Отличный старт!', desc: 'Правильный ответ на первый вопрос' });
        }

        // Halfway
        if (this.currentQuestion === Math.floor(this.totalQuestions / 2) && this.score === (this.currentQuestion + 1) * this.options.pointsPerCorrect) {
            newAchievements.push({ icon: '🔥', title: 'На полпути!', desc: 'Все ответы правильные до середины' });
        }

        // Perfect score
        if (this.currentQuestion === this.totalQuestions - 1 && this.score === this.totalQuestions * this.options.pointsPerCorrect) {
            newAchievements.push({ icon: '👑', title: 'Идеально!', desc: 'Все ответы правильные!' });
        }

        newAchievements.forEach(ach => {
            this.achievements.push(ach);
            this.showAchievementPopup(ach);
        });
    }

    showAchievementPopup(achievement) {
        const popup = document.createElement('div');
        popup.className = 'achievement-popup';
        popup.innerHTML = `
            <div class="achievement-icon">${achievement.icon}</div>
            <div class="achievement-content">
                <div class="achievement-title">${achievement.title}</div>
                <div class="achievement-desc">${achievement.desc}</div>
            </div>
        `;
        document.body.appendChild(popup);

        setTimeout(() => popup.classList.add('show'), 100);
        setTimeout(() => {
            popup.classList.remove('show');
            setTimeout(() => popup.remove(), 300);
        }, 3000);
    }

    showResults() {
        const percentage = Math.round((this.score / (this.totalQuestions * this.options.pointsPerCorrect)) * 100);
        
        let resultIcon = '🎉';
        let resultTitle = 'Отличная работа!';
        
        if (percentage === 100) {
            resultIcon = '🏆';
            resultTitle = 'Идеальный результат!';
        } else if (percentage >= 80) {
            resultIcon = '⭐';
            resultTitle = 'Превосходно!';
        } else if (percentage >= 60) {
            resultIcon = '👍';
            resultTitle = 'Хорошо!';
        } else {
            resultIcon = '📚';
            resultTitle = 'Продолжайте учиться!';
        }

        document.querySelector('.quiz-body').style.display = 'none';
        document.querySelector('.quiz-result').style.display = 'block';
        document.querySelector('.result-icon').textContent = resultIcon;
        document.querySelector('.result-title').textContent = resultTitle;
        document.querySelector('.final-score').textContent = this.score;
        document.querySelector('.result-percentage').textContent = percentage + '%';

        if (this.achievements.length > 0) {
            const achievementsHtml = this.achievements.map(ach => `
                <div class="achievement-badge">
                    <span class="badge-icon">${ach.icon}</span>
                    <span class="badge-title">${ach.title}</span>
                </div>
            `).join('');
            document.querySelector('.result-achievements').innerHTML = `
                <h4>Полученные достижения:</h4>
                <div class="achievements-grid">${achievementsHtml}</div>
            `;
        }
    }

    restart() {
        this.currentQuestion = 0;
        this.score = 0;
        this.achievements = [];
        this.questions = this.shuffleArray([...this.allQuestions]); // Re-shuffle questions
        
        document.querySelector('.quiz-body').style.display = 'block';
        document.querySelector('.quiz-result').style.display = 'none';
        document.querySelector('.progress-fill').style.width = '0%';
        document.querySelector('.current-q').textContent = '1';
        document.querySelector('.score-value').textContent = '0';
        document.querySelector('.quiz-question').innerHTML = this.renderQuestion(0);
    }
}

// Export to window
window.QuizGame = QuizGame;
