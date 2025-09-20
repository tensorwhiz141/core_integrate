const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const fs = require('fs').promises;
const path = require('path');

// List of available agents in BHIV Core
const AVAILABLE_AGENTS = [
  {
    name: 'EMSAgent',
    description: 'Employee Management System Agent for productivity, compliance, workflow, and well-being',
    tags: ['productivity', 'compliance', 'workflow', 'well-being'],
    version: '1.0.0',
    active: true,
    capabilities: [
      'Work pause/resume management',
      'Break and productivity alerts',
      'Daily AIMS report generation',
      'Privacy consent management',
      'Workflow summary analysis'
    ],
    endpoints: [
      '/api/ems/ask',
      '/api/ems/consent',
      '/api/ems/alerts',
      '/api/ems/reports',
      '/api/ems/status'
    ]
  },
  {
    name: 'WorkflowOptimizer',
    description: 'ML-based workflow optimization agent',
    tags: ['optimization', 'ml', 'insights'],
    version: '1.2.0',
    active: true,
    capabilities: [
      'Task priority analysis',
      'Resource allocation optimization',
      'Bottleneck detection',
      'Performance insights'
    ],
    endpoints: [
      '/api/ai/insights',
      '/api/ai/optimize'
    ]
  },
  {
    name: 'TaskAnalyzer',
    description: 'Task management and analysis agent',
    tags: ['tasks', 'analytics', 'planning'],
    version: '1.1.0',
    active: true,
    capabilities: [
      'Task dependency analysis',
      'Deadline management',
      'Progress tracking',
      'Team workload analysis'
    ],
    endpoints: [
      '/api/tasks',
      '/api/dashboard/tasks-overview'
    ]
  }
];

// @route   GET /api/list-agents
// @desc    Get list of all available agents in BHIV Core
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { active, tags, name } = req.query;

    let filteredAgents = [...AVAILABLE_AGENTS];

    // Filter by active status
    if (active !== undefined) {
      const isActive = active === 'true';
      filteredAgents = filteredAgents.filter(agent => agent.active === isActive);
    }

    // Filter by tags
    if (tags) {
      const searchTags = tags.split(',').map(tag => tag.trim().toLowerCase());
      filteredAgents = filteredAgents.filter(agent => 
        agent.tags.some(tag => searchTags.includes(tag.toLowerCase()))
      );
    }

    // Filter by name
    if (name) {
      filteredAgents = filteredAgents.filter(agent => 
        agent.name.toLowerCase().includes(name.toLowerCase())
      );
    }

    // Add runtime status information
    const agentsWithStatus = await Promise.all(
      filteredAgents.map(async (agent) => {
        const status = await getAgentStatus(agent.name);
        return {
          ...agent,
          status
        };
      })
    );

    res.json({
      success: true,
      data: agentsWithStatus,
      total: agentsWithStatus.length,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('List agents error:', error);
    res.status(500).json({ 
      error: 'Failed to list agents',
      details: error.message 
    });
  }
});

// @route   GET /api/list-agents/:name
// @desc    Get detailed information about a specific agent
// @access  Private
router.get('/:name', auth, async (req, res) => {
  try {
    const agentName = req.params.name;
    
    const agent = AVAILABLE_AGENTS.find(a => 
      a.name.toLowerCase() === agentName.toLowerCase()
    );

    if (!agent) {
      return res.status(404).json({ 
        error: 'Agent not found',
        availableAgents: AVAILABLE_AGENTS.map(a => a.name)
      });
    }

    // Get detailed status and metrics
    const detailedStatus = await getDetailedAgentStatus(agent.name);
    
    const agentDetails = {
      ...agent,
      status: detailedStatus,
      lastUpdated: new Date().toISOString()
    };

    res.json({
      success: true,
      data: agentDetails
    });

  } catch (error) {
    console.error('Get agent details error:', error);
    res.status(500).json({ 
      error: 'Failed to get agent details',
      details: error.message 
    });
  }
});

// @route   POST /api/list-agents/:name/execute
// @desc    Execute a command on a specific agent
// @access  Private
router.post('/:name/execute', auth, async (req, res) => {
  try {
    const agentName = req.params.name;
    const { command, parameters } = req.body;

    const agent = AVAILABLE_AGENTS.find(a => 
      a.name.toLowerCase() === agentName.toLowerCase()
    );

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    if (!agent.active) {
      return res.status(503).json({ error: 'Agent is not active' });
    }

    // Route to appropriate agent execution
    let result;
    switch (agentName.toLowerCase()) {
      case 'emsagent':
        result = await executeEMSAgent(command, parameters, req.user.id);
        break;
      case 'workflowoptimizer':
        result = await executeWorkflowOptimizer(command, parameters);
        break;
      case 'taskanalyzer':
        result = await executeTaskAnalyzer(command, parameters);
        break;
      default:
        return res.status(400).json({ error: 'Agent execution not implemented' });
    }

    res.json({
      success: true,
      agent: agentName,
      command,
      result,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Agent execution error:', error);
    res.status(500).json({ 
      error: 'Failed to execute agent command',
      details: error.message 
    });
  }
});

// Helper function to get basic agent status
async function getAgentStatus(agentName) {
  try {
    switch (agentName.toLowerCase()) {
      case 'emsagent':
        return await getEMSAgentStatus();
      case 'workflowoptimizer':
        return await getWorkflowOptimizerStatus();
      case 'taskanalyzer':
        return await getTaskAnalyzerStatus();
      default:
        return {
          health: 'unknown',
          lastActivity: null,
          responseTime: null
        };
    }
  } catch (error) {
    return {
      health: 'error',
      error: error.message,
      lastActivity: null,
      responseTime: null
    };
  }
}

// Helper function to get detailed agent status
async function getDetailedAgentStatus(agentName) {
  const basicStatus = await getAgentStatus(agentName);
  
  // Add more detailed metrics
  return {
    ...basicStatus,
    metrics: {
      totalExecutions: await getTotalExecutions(agentName),
      averageResponseTime: await getAverageResponseTime(agentName),
      successRate: await getSuccessRate(agentName),
      lastError: await getLastError(agentName)
    }
  };
}

// Agent-specific status functions
async function getEMSAgentStatus() {
  try {
    // Check if EMS agent file exists and is accessible
    const agentPath = path.join(__dirname, '..', 'agents', 'ems_agent.py');
    await fs.access(agentPath);
    
    return {
      health: 'healthy',
      lastActivity: new Date().toISOString(),
      responseTime: Math.random() * 100 + 50 // Simulated
    };
  } catch (error) {
    return {
      health: 'unhealthy',
      error: 'Agent file not accessible',
      lastActivity: null,
      responseTime: null
    };
  }
}

async function getWorkflowOptimizerStatus() {
  return {
    health: 'healthy',
    lastActivity: new Date().toISOString(),
    responseTime: Math.random() * 200 + 100
  };
}

async function getTaskAnalyzerStatus() {
  return {
    health: 'healthy',
    lastActivity: new Date().toISOString(),
    responseTime: Math.random() * 150 + 75
  };
}

// Execution functions for different agents
async function executeEMSAgent(command, parameters, userId) {
  // This would integrate with the actual EMS agent
  return {
    response: `EMS Agent executed command: ${command}`,
    confidence: 0.9,
    executionTime: Math.random() * 100 + 50
  };
}

async function executeWorkflowOptimizer(command, parameters) {
  return {
    response: `Workflow Optimizer executed command: ${command}`,
    optimizations: ['Task reordering', 'Resource balancing'],
    executionTime: Math.random() * 200 + 100
  };
}

async function executeTaskAnalyzer(command, parameters) {
  return {
    response: `Task Analyzer executed command: ${command}`,
    analysis: ['Dependency check', 'Priority assessment'],
    executionTime: Math.random() * 150 + 75
  };
}

// Metrics helper functions
async function getTotalExecutions(agentName) {
  // This would query the logs for total executions
  return Math.floor(Math.random() * 1000) + 100;
}

async function getAverageResponseTime(agentName) {
  // This would calculate from logs
  return Math.random() * 200 + 50;
}

async function getSuccessRate(agentName) {
  // This would calculate from logs
  return Math.random() * 0.2 + 0.8; // 80-100%
}

async function getLastError(agentName) {
  // This would get the last error from logs
  return null; // No recent errors
}

module.exports = router;