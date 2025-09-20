const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const adminAuth = require('../middleware/adminAuth');
const { rlFeedback } = require('../services/rlFeedbackService');
const { logger } = require('../services/bhivLogger');

// @route   POST /api/feedback
// @desc    Provide feedback on EMS agent responses
// @access  Private
router.post('/', auth, async (req, res) => {
  try {
    const { sessionId, feedbackType, message } = req.body;
    
    if (!sessionId || !feedbackType) {
      return res.status(400).json({ 
        error: 'Session ID and feedback type are required' 
      });
    }

    if (!['positive', 'neutral', 'negative'].includes(feedbackType)) {
      return res.status(400).json({ 
        error: 'Feedback type must be positive, neutral, or negative' 
      });
    }

    const result = await rlFeedback.processFeedback(
      sessionId,
      feedbackType,
      message || '',
      req.user.id
    );

    res.json({
      success: true,
      message: 'Feedback processed successfully',
      data: result
    });

  } catch (error) {
    console.error('Feedback API error:', error);
    res.status(500).json({ 
      error: 'Failed to process feedback',
      details: error.message 
    });
  }
});

// @route   GET /api/feedback/analytics
// @desc    Get feedback analytics
// @access  Admin only
router.get('/analytics', auth, adminAuth, async (req, res) => {
  try {
    const { 
      startDate, 
      endDate, 
      agent = 'EMSAgent',
      limit = 100 
    } = req.query;

    const analytics = await rlFeedback.getFeedbackAnalytics({
      agent,
      startDate,
      endDate,
      limit: parseInt(limit)
    });

    res.json({
      success: true,
      data: analytics
    });

  } catch (error) {
    console.error('Feedback analytics error:', error);
    res.status(500).json({ 
      error: 'Failed to get feedback analytics',
      details: error.message 
    });
  }
});

// @route   GET /api/feedback/scoring-rules
// @desc    Get current scoring rules
// @access  Admin only
router.get('/scoring-rules', auth, adminAuth, async (req, res) => {
  try {
    const rules = rlFeedback.getScoringRules();
    
    res.json({
      success: true,
      data: rules
    });

  } catch (error) {
    console.error('Scoring rules error:', error);
    res.status(500).json({ 
      error: 'Failed to get scoring rules',
      details: error.message 
    });
  }
});

// @route   PUT /api/feedback/scoring-rules
// @desc    Update scoring rules
// @access  Admin only
router.put('/scoring-rules', auth, adminAuth, async (req, res) => {
  try {
    const { rules } = req.body;
    
    if (!rules) {
      return res.status(400).json({ 
        error: 'Rules object is required' 
      });
    }

    rlFeedback.updateScoringRulesManually(rules);
    
    res.json({
      success: true,
      message: 'Scoring rules updated successfully',
      data: rlFeedback.getScoringRules()
    });

  } catch (error) {
    console.error('Update scoring rules error:', error);
    res.status(500).json({ 
      error: 'Failed to update scoring rules',
      details: error.message 
    });
  }
});

// @route   GET /api/feedback/logs
// @desc    Get feedback logs with filtering
// @access  Admin only
router.get('/logs', auth, adminAuth, async (req, res) => {
  try {
    const {
      agent = 'EMSAgent',
      startDate,
      endDate,
      minConfidence,
      limit = 50,
      offset = 0
    } = req.query;

    const logs = await logger.getFilteredLogs({
      agent,
      startDate,
      endDate,
      minConfidence: minConfidence ? parseFloat(minConfidence) : null,
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    res.json({
      success: true,
      data: logs
    });

  } catch (error) {
    console.error('Feedback logs error:', error);
    res.status(500).json({ 
      error: 'Failed to get feedback logs',
      details: error.message 
    });
  }
});

// @route   POST /api/feedback/reward
// @desc    Manually assign reward to a session
// @access  Admin only
router.post('/reward', auth, adminAuth, async (req, res) => {
  try {
    const { sessionId, reward, reason } = req.body;
    
    if (!sessionId || reward === undefined) {
      return res.status(400).json({ 
        error: 'Session ID and reward are required' 
      });
    }

    if (![1, 0, -1].includes(reward)) {
      return res.status(400).json({ 
        error: 'Reward must be 1, 0, or -1' 
      });
    }

    const feedbackMessage = JSON.stringify({
      type: 'manual_reward',
      reason: reason || 'Manual reward assignment',
      userId: req.user.id,
      timestamp: new Date().toISOString()
    });

    const updatedLog = await logger.updateLogWithFeedback(
      sessionId,
      reward,
      feedbackMessage
    );

    res.json({
      success: true,
      message: 'Reward assigned successfully',
      data: { sessionId, reward, updatedLog }
    });

  } catch (error) {
    console.error('Manual reward error:', error);
    res.status(500).json({ 
      error: 'Failed to assign reward',
      details: error.message 
    });
  }
});

module.exports = router;