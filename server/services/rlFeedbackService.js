/**
 * Reinforcement Learning Feedback Loop Service
 * Handles scoring, rewards, and learning from user feedback
 */

const { logger } = require('./bhivLogger');

class RLFeedbackService {
  constructor() {
    this.scoringRules = {
      confidence: {
        high: { threshold: 0.7, reward: 1 },
        low: { threshold: 0.4, reward: -1 }
      },
      feedback: {
        positive: 1,
        neutral: 0,
        negative: -1
      }
    };
  }

  /**
   * Calculate reward based on confidence and other factors
   * @param {number} confidence - Confidence score (0-1)
   * @param {Object} metadata - Additional metadata for scoring
   * @returns {number} Reward value (-1, 0, 1)
   */
  calculateReward(confidence, metadata = {}) {
    let reward = 0;

    // Apply confidence-based scoring rules
    if (confidence > this.scoringRules.confidence.high.threshold) {
      reward = this.scoringRules.confidence.high.reward;
    } else if (confidence < this.scoringRules.confidence.low.threshold) {
      reward = this.scoringRules.confidence.low.reward;
    }

    // Apply additional scoring rules based on metadata
    if (metadata.queryType) {
      switch (metadata.queryType) {
        case 'pause_work':
        case 'aims_report':
          // High-priority actions get bonus
          reward = Math.min(reward + 0.5, 1);
          break;
        case 'general':
          // General queries get penalty
          reward = Math.max(reward - 0.2, -1);
          break;
      }
    }

    // Ensure reward is within bounds
    return Math.max(-1, Math.min(1, Math.round(reward)));
  }

  /**
   * Process manual feedback from supervisors/users
   * @param {string} sessionId - Session ID to update
   * @param {string} feedbackType - 'positive', 'neutral', 'negative'
   * @param {string} feedbackMessage - Optional feedback message
   * @param {string} userId - User providing feedback
   * @returns {Object} Updated log entry
   */
  async processFeedback(sessionId, feedbackType, feedbackMessage = '', userId = null) {
    try {
      // Calculate reward based on feedback type
      const reward = this.scoringRules.feedback[feedbackType] || 0;
      
      // Prepare feedback data
      const feedback = {
        type: feedbackType,
        message: feedbackMessage,
        userId,
        timestamp: new Date().toISOString()
      };

      // Update log with feedback
      const updatedLog = await logger.updateLogWithFeedback(
        sessionId, 
        reward, 
        JSON.stringify(feedback)
      );

      // Learn from feedback (update internal models if needed)
      await this.learnFromFeedback(sessionId, feedbackType, reward);

      return {
        success: true,
        sessionId,
        reward,
        feedback,
        updatedLog
      };
    } catch (error) {
      console.error('Failed to process feedback:', error);
      throw error;
    }
  }

  /**
   * Learn from feedback to improve future predictions
   * @param {string} sessionId - Session ID
   * @param {string} feedbackType - Type of feedback
   * @param {number} reward - Calculated reward
   */
  async learnFromFeedback(sessionId, feedbackType, reward) {
    try {
      // Get the original log entry
      const logs = await logger.readLogs();
      const originalLog = logs.find(log => 
        log.session_id === sessionId || 
        (log.metadata && log.metadata.session_id === sessionId)
      );

      if (!originalLog) {
        console.warn(`Original log not found for session ${sessionId}`);
        return;
      }

      // Extract learning features
      const learningData = {
        confidence: originalLog.confidence,
        queryType: originalLog.query_type,
        tags: originalLog.tags,
        reward: originalLog.reward,
        newReward: reward,
        feedbackType,
        timestamp: new Date().toISOString()
      };

      // Store learning data for future model updates
      await this.storeLearningData(learningData);

      // Update scoring rules if needed
      await this.updateScoringRules(learningData);

    } catch (error) {
      console.error('Failed to learn from feedback:', error);
    }
  }

  /**
   * Store learning data for future model training
   * @param {Object} learningData - Data to store for learning
   */
  async storeLearningData(learningData) {
    const learningLogEntry = {
      timestamp: new Date().toISOString(),
      type: 'learning_data',
      agent: 'RLFeedbackService',
      data: learningData,
      reward: 0,
      feedback: null
    };

    await logger.appendToLog(learningLogEntry);
  }

  /**
   * Update scoring rules based on feedback patterns
   * @param {Object} learningData - Learning data to analyze
   */
  async updateScoringRules(learningData) {
    // Simple adaptive scoring - can be enhanced with ML models
    const { confidence, queryType, feedbackType, newReward } = learningData;

    // If we got negative feedback on high confidence, adjust threshold
    if (confidence > 0.7 && feedbackType === 'negative') {
      this.scoringRules.confidence.high.threshold = Math.min(
        this.scoringRules.confidence.high.threshold + 0.05,
        0.9
      );
    }

    // If we got positive feedback on low confidence, adjust threshold
    if (confidence < 0.4 && feedbackType === 'positive') {
      this.scoringRules.confidence.low.threshold = Math.max(
        this.scoringRules.confidence.low.threshold - 0.05,
        0.1
      );
    }

    // Log rule updates
    await logger.log('info', 'Scoring rules updated', {
      previousRules: { ...this.scoringRules },
      trigger: learningData
    });
  }

  /**
   * Get feedback analytics
   * @param {Object} options - Analytics options
   * @returns {Object} Feedback analytics
   */
  async getFeedbackAnalytics(options = {}) {
    try {
      const logs = await logger.getFilteredLogs(options);
      
      const analytics = {
        totalFeedbacks: 0,
        feedbackTypes: {
          positive: 0,
          neutral: 0,
          negative: 0
        },
        averageReward: 0,
        confidenceCorrelation: {
          highConfidencePositiveFeedback: 0,
          lowConfidenceNegativeFeedback: 0
        },
        improvementTrend: []
      };

      let totalReward = 0;
      const feedbackLogs = logs.logs.filter(log => log.feedback);

      feedbackLogs.forEach(log => {
        analytics.totalFeedbacks++;
        totalReward += log.reward;

        try {
          const feedback = JSON.parse(log.feedback);
          if (feedback.type) {
            analytics.feedbackTypes[feedback.type]++;
          }

          // Analyze confidence correlation
          if (log.confidence > 0.7 && feedback.type === 'positive') {
            analytics.confidenceCorrelation.highConfidencePositiveFeedback++;
          }
          if (log.confidence < 0.4 && feedback.type === 'negative') {
            analytics.confidenceCorrelation.lowConfidenceNegativeFeedback++;
          }
        } catch (e) {
          // Handle legacy feedback format
        }
      });

      analytics.averageReward = analytics.totalFeedbacks > 0 
        ? totalReward / analytics.totalFeedbacks 
        : 0;

      return analytics;
    } catch (error) {
      console.error('Failed to get feedback analytics:', error);
      throw error;
    }
  }

  /**
   * Get current scoring rules
   * @returns {Object} Current scoring rules
   */
  getScoringRules() {
    return { ...this.scoringRules };
  }

  /**
   * Update scoring rules manually
   * @param {Object} newRules - New scoring rules
   */
  updateScoringRulesManually(newRules) {
    this.scoringRules = { ...this.scoringRules, ...newRules };
    
    // Log the manual update
    logger.log('info', 'Scoring rules manually updated', {
      newRules: this.scoringRules
    });
  }
}

// Singleton instance
const rlFeedbackService = new RLFeedbackService();

module.exports = {
  RLFeedbackService,
  rlFeedback: rlFeedbackService
};