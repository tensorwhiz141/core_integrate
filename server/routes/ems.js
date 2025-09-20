const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { spawn } = require('child_process');
const path = require('path');
const { logger } = require('../services/bhivLogger');
const { rlFeedback } = require('../services/rlFeedbackService');
const User = require('../models/User');
const Aim = require('../models/Aim');
const Task = require('../models/Task');
const MonitoringAlert = require('../models/MonitoringAlert');
const { v4: uuidv4 } = require('uuid');

// @route   POST /api/ems/consent
// @desc    Toggle privacy/monitoring consent preference
// @access  Private
router.post('/consent', auth, async (req, res) => {
  try {
    const { consent } = req.body; // true/false
    const userId = req.user.id;

    // Update user's monitoring consent
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    user.monitoringConsent = consent;
    user.consentUpdatedAt = new Date();
    await user.save();

    // Log the consent change
    const sessionId = uuidv4();
    await logger.logEMSOutput({
      query: `Consent toggle ${consent ? 'on' : 'off'}`,
      agent: 'EMSAgent',
      response: `Privacy consent updated: ${consent ? 'Monitoring enabled' : 'Monitoring disabled'}`,
      confidence: 1.0,
      query_type: 'consent_toggle',
      tags: ['privacy', 'consent', 'compliance'],
      user_id: userId,
      session_id: sessionId,
      metadata: { consent, previousConsent: user.monitoringConsent }
    });

    res.json({
      success: true,
      message: `Monitoring ${consent ? 'resumed' : 'paused'} successfully`,
      monitoringPaused: !consent,
      sessionId
    });

  } catch (error) {
    console.error('EMS consent error:', error);
    res.status(500).json({ 
      error: 'Failed to update consent',
      details: error.message 
    });
  }
});

// @route   GET /api/ems/alerts
// @desc    Fetch compliance and productivity alerts
// @access  Private
router.get('/alerts', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { type, severity, limit = 20 } = req.query;

    // Build filter for alerts
    const filter = { userId };
    if (type) filter.type = type;
    if (severity) filter.severity = severity;

    // Get alerts from database
    const alerts = await MonitoringAlert.find(filter)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    // Generate additional EMS-specific alerts
    const emsAlerts = await generateEMSAlerts(userId);

    // Combine and format alerts
    const allAlerts = [
      ...alerts.map(alert => ({
        id: alert._id,
        type: alert.type,
        severity: alert.severity,
        message: alert.message,
        createdAt: alert.createdAt,
        source: 'monitoring'
      })),
      ...emsAlerts
    ];

    // Log the alert request
    const sessionId = uuidv4();
    await logger.logEMSOutput({
      query: 'Fetch compliance and productivity alerts',
      agent: 'EMSAgent',
      response: `Retrieved ${allAlerts.length} alerts for user`,
      confidence: 0.9,
      query_type: 'alert_fetch',
      tags: ['alerts', 'compliance', 'productivity'],
      user_id: userId,
      session_id: sessionId,
      metadata: { alertCount: allAlerts.length, filters: { type, severity } }
    });

    res.json({
      success: true,
      data: allAlerts,
      total: allAlerts.length,
      sessionId
    });

  } catch (error) {
    console.error('EMS alerts error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch alerts',
      details: error.message 
    });
  }
});

// @route   GET /api/ems/reports
// @desc    Generate daily AIMS report (auto-summarize logs)
// @access  Private
router.get('/reports', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { date, type = 'daily' } = req.query;

    const reportDate = date ? new Date(date) : new Date();
    const startOfDay = new Date(reportDate.setHours(0, 0, 0, 0));
    const endOfDay = new Date(reportDate.setHours(23, 59, 59, 999));

    // Get user's aims for the day
    const aims = await Aim.find({
      user: userId,
      date: { $gte: startOfDay, $lte: endOfDay }
    }).populate('department', 'name');

    // Get user's tasks for the day
    const tasks = await Task.find({
      assignee: userId,
      updatedAt: { $gte: startOfDay, $lte: endOfDay }
    }).populate('department', 'name');

    // Get EMS logs for the day
    const logs = await logger.getFilteredLogs({
      agent: 'EMSAgent',
      startDate: startOfDay.toISOString(),
      endDate: endOfDay.toISOString()
    });

    // Generate report summary
    const report = {
      date: reportDate.toISOString().split('T')[0],
      type,
      summary: {
        aimsCreated: aims.length,
        tasksUpdated: tasks.length,
        emsInteractions: logs.total,
        averageConfidence: logs.logs.length > 0 
          ? logs.logs.reduce((sum, log) => sum + log.confidence, 0) / logs.logs.length 
          : 0
      },
      aims: aims.map(aim => ({
        id: aim._id,
        content: aim.aims,
        department: aim.department?.name,
        createdAt: aim.createdAt
      })),
      tasks: tasks.map(task => ({
        id: task._id,
        title: task.title,
        status: task.status,
        priority: task.priority,
        department: task.department?.name
      })),
      insights: generateDailyInsights(aims, tasks, logs.logs),
      recommendations: generateRecommendations(aims, tasks, logs.logs)
    };

    // Log the report generation
    const sessionId = uuidv4();
    await logger.logEMSOutput({
      query: `Generate ${type} AIMS report for ${reportDate.toISOString().split('T')[0]}`,
      agent: 'EMSAgent',
      response: 'Daily AIMS report generated successfully',
      confidence: 0.95,
      query_type: 'aims_report',
      tags: ['reports', 'aims', 'productivity'],
      user_id: userId,
      session_id: sessionId,
      metadata: { reportType: type, date: reportDate.toISOString().split('T')[0] }
    });

    res.json({
      success: true,
      data: report,
      sessionId
    });

  } catch (error) {
    console.error('EMS reports error:', error);
    res.status(500).json({ 
      error: 'Failed to generate report',
      details: error.message 
    });
  }
});

// @route   POST /api/ems/ask
// @desc    Route EMS queries via Orchestrator
// @access  Private
router.post('/ask', auth, async (req, res) => {
  try {
    const { query, context } = req.body;
    const userId = req.user.id;

    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }

    const sessionId = uuidv4();

    // Call EMS agent via Python
    const result = await callEMSAgent(query, {
      ...context,
      userId,
      sessionId
    });

    // Log the interaction
    await logger.logEMSOutput({
      query,
      agent: 'EMSAgent',
      response: result.response,
      confidence: result.confidence,
      query_type: result.query_type,
      tags: result.tags,
      user_id: userId,
      session_id: sessionId,
      metadata: {
        ...context,
        processingTime: result.processingTime
      },
      log: result.log
    });

    res.json({
      success: true,
      data: {
        response: result.response,
        confidence: result.confidence,
        queryType: result.query_type,
        sessionId,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('EMS ask error:', error);
    res.status(500).json({ 
      error: 'Failed to process query',
      details: error.message 
    });
  }
});

// @route   GET /api/ems/status
// @desc    Get EMS agent status and health
// @access  Private
router.get('/status', auth, async (req, res) => {
  try {
    const userId = req.user.id;

    // Get recent EMS activity
    const recentLogs = await logger.getFilteredLogs({
      agent: 'EMSAgent',
      limit: 10
    });

    // Get user consent status
    const user = await User.findById(userId).select('monitoringConsent consentUpdatedAt');

    const status = {
      agentActive: true,
      version: '1.0.0',
      lastActivity: recentLogs.logs.length > 0 ? recentLogs.logs[0].timestamp : null,
      totalInteractions: recentLogs.total,
      userConsent: user?.monitoringConsent || false,
      consentLastUpdated: user?.consentUpdatedAt,
      tags: ['productivity', 'compliance', 'workflow', 'well-being']
    };

    res.json({
      success: true,
      data: status
    });

  } catch (error) {
    console.error('EMS status error:', error);
    res.status(500).json({ 
      error: 'Failed to get EMS status',
      details: error.message 
    });
  }
});

// Helper function to call EMS agent
async function callEMSAgent(query, context = {}) {
  return new Promise((resolve, reject) => {
    const pythonPath = process.env.PYTHON_PATH || 'python';
    const agentPath = path.join(__dirname, '..', 'agents', 'ems_agent.py');
    
    const child = spawn(pythonPath, [agentPath]);
    
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`EMS Agent failed with code ${code}: ${stderr}`));
        return;
      }

      try {
        // For now, simulate the response since we'd need to modify the Python script
        // to accept input via stdin or command line args
        const result = {
          response: `EMS processed: "${query}"`,
          confidence: Math.random() * 0.4 + 0.6, // 0.6-1.0
          query_type: 'general',
          tags: ['productivity', 'workflow'],
          log: JSON.stringify({
            timestamp: new Date().toISOString(),
            input: query,
            context,
            processingTime: Math.random() * 100 + 50
          }),
          processingTime: Math.random() * 100 + 50
        };
        resolve(result);
      } catch (error) {
        reject(new Error(`Failed to parse EMS Agent output: ${error.message}`));
      }
    });

    // Send query to the agent
    child.stdin.write(JSON.stringify({ query, context }));
    child.stdin.end();
  });
}

// Helper function to generate EMS-specific alerts
async function generateEMSAlerts(userId) {
  const alerts = [];
  
  // Check for productivity patterns
  const recentLogs = await logger.getFilteredLogs({
    agent: 'EMSAgent',
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // Last 24 hours
    limit: 100
  });

  // Generate productivity alert if low activity
  if (recentLogs.total < 5) {
    alerts.push({
      id: `ems_${Date.now()}_1`,
      type: 'productivity',
      severity: 'medium',
      message: 'Low EMS interaction detected in the last 24 hours',
      createdAt: new Date(),
      source: 'ems'
    });
  }

  // Generate compliance alert if low confidence queries
  const lowConfidenceLogs = recentLogs.logs.filter(log => log.confidence < 0.5);
  if (lowConfidenceLogs.length > 3) {
    alerts.push({
      id: `ems_${Date.now()}_2`,
      type: 'compliance',
      severity: 'high',
      message: 'Multiple low-confidence EMS responses detected',
      createdAt: new Date(),
      source: 'ems'
    });
  }

  return alerts;
}

// Helper function to generate daily insights
function generateDailyInsights(aims, tasks, logs) {
  const insights = [];

  // Analyze aims completion
  if (aims.length > 0) {
    insights.push({
      type: 'aims',
      message: `Created ${aims.length} aim(s) today`,
      impact: aims.length >= 3 ? 'high' : 'medium'
    });
  }

  // Analyze task activity
  const completedTasks = tasks.filter(task => task.status === 'Completed');
  if (completedTasks.length > 0) {
    insights.push({
      type: 'productivity',
      message: `Completed ${completedTasks.length} task(s) today`,
      impact: 'high'
    });
  }

  // Analyze EMS interactions
  if (logs.length > 0) {
    const avgConfidence = logs.reduce((sum, log) => sum + log.confidence, 0) / logs.length;
    insights.push({
      type: 'system',
      message: `Average EMS confidence: ${(avgConfidence * 100).toFixed(1)}%`,
      impact: avgConfidence > 0.8 ? 'high' : avgConfidence > 0.6 ? 'medium' : 'low'
    });
  }

  return insights;
}

// Helper function to generate recommendations
function generateRecommendations(aims, tasks, logs) {
  const recommendations = [];

  if (aims.length === 0) {
    recommendations.push('Consider setting daily aims to improve focus and productivity');
  }

  if (tasks.filter(task => task.status === 'Completed').length === 0) {
    recommendations.push('Try to complete at least one task today');
  }

  if (logs.length === 0) {
    recommendations.push('Interact with EMS system for better productivity insights');
  }

  const lowConfidenceLogs = logs.filter(log => log.confidence < 0.6);
  if (lowConfidenceLogs.length > logs.length / 2) {
    recommendations.push('Consider providing feedback to improve EMS response quality');
  }

  return recommendations;
}

module.exports = router;