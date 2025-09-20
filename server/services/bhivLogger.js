/**
 * BHIV Core Logger - Enhanced logging system for EMS integration
 * Supports structured logging with append-only format for blockchain preparation
 */

const fs = require('fs').promises;
const path = require('path');
const { createWriteStream } = require('fs');

class BHIVLogger {
  constructor() {
    this.logFilePath = path.join(__dirname, '..', 'logs', 'bhiv_logs.jsonl');
    this.ensureLogDirectory();
  }

  async ensureLogDirectory() {
    const logDir = path.dirname(this.logFilePath);
    try {
      await fs.mkdir(logDir, { recursive: true });
    } catch (error) {
      console.error('Failed to create log directory:', error);
    }
  }

  /**
   * Log EMS agent output with structured format
   * @param {Object} logData - The log data to write
   */
  async logEMSOutput(logData) {
    const timestamp = new Date().toISOString();
    
    const logEntry = {
      timestamp,
      query: logData.query || '',
      agent: logData.agent || 'EMSAgent',
      response: logData.response || '',
      confidence: logData.confidence || 0,
      reward: this.calculateInitialReward(logData.confidence),
      feedback: logData.feedback || null,
      query_type: logData.query_type || 'unknown',
      tags: logData.tags || [],
      trace_log: logData.log || '',
      user_id: logData.user_id || null,
      session_id: logData.session_id || null,
      metadata: logData.metadata || {}
    };

    return this.appendToLog(logEntry);
  }

  /**
   * Log general BHIV Core activities
   * @param {string} level - Log level (info, warn, error, debug)
   * @param {string} message - Log message
   * @param {Object} metadata - Additional metadata
   */
  async log(level, message, metadata = {}) {
    const timestamp = new Date().toISOString();
    
    const logEntry = {
      timestamp,
      level,
      message,
      agent: 'BHIVCore',
      metadata,
      reward: 0,
      feedback: null
    };

    return this.appendToLog(logEntry);
  }

  /**
   * Update existing log entry with feedback/reward
   * @param {string} sessionId - Session ID to find the log entry
   * @param {number} reward - Reward value (-1, 0, 1)
   * @param {string} feedback - Feedback message
   */
  async updateLogWithFeedback(sessionId, reward, feedback) {
    try {
      // Read existing logs
      const logs = await this.readLogs();
      
      // Find the log entry to update
      const targetLogIndex = logs.findIndex(log => 
        log.session_id === sessionId || 
        (log.metadata && log.metadata.session_id === sessionId)
      );

      if (targetLogIndex === -1) {
        throw new Error(`Log entry with session ID ${sessionId} not found`);
      }

      // Create updated log entry
      const updatedEntry = {
        ...logs[targetLogIndex],
        reward,
        feedback,
        updated_at: new Date().toISOString()
      };

      // Append the updated entry (append-only format)
      return this.appendToLog(updatedEntry);
    } catch (error) {
      console.error('Failed to update log with feedback:', error);
      throw error;
    }
  }

  /**
   * Calculate initial reward based on confidence score
   * @param {number} confidence - Confidence score (0-1)
   * @returns {number} Initial reward (-1, 0, 1)
   */
  calculateInitialReward(confidence) {
    if (confidence > 0.7) return 1;
    if (confidence < 0.4) return -1;
    return 0;
  }

  /**
   * Append log entry to the JSONL file (append-only)
   * @param {Object} logEntry - Log entry to append
   */
  async appendToLog(logEntry) {
    try {
      const logLine = JSON.stringify(logEntry) + '\n';
      await fs.appendFile(this.logFilePath, logLine, 'utf8');
      return logEntry;
    } catch (error) {
      console.error('Failed to append to log file:', error);
      throw error;
    }
  }

  /**
   * Read all logs from the JSONL file
   * @returns {Array} Array of log entries
   */
  async readLogs() {
    try {
      const data = await fs.readFile(this.logFilePath, 'utf8');
      const lines = data.trim().split('\n').filter(line => line.trim());
      return lines.map(line => JSON.parse(line));
    } catch (error) {
      if (error.code === 'ENOENT') {
        return []; // File doesn't exist yet
      }
      console.error('Failed to read logs:', error);
      throw error;
    }
  }

  /**
   * Get logs with filtering and pagination
   * @param {Object} options - Filtering options
   * @returns {Object} Filtered logs with metadata
   */
  async getFilteredLogs(options = {}) {
    const {
      agent = null,
      startDate = null,
      endDate = null,
      minConfidence = null,
      tags = [],
      limit = 100,
      offset = 0
    } = options;

    try {
      const allLogs = await this.readLogs();
      
      let filteredLogs = allLogs.filter(log => {
        // Filter by agent
        if (agent && log.agent !== agent) return false;
        
        // Filter by date range
        if (startDate && new Date(log.timestamp) < new Date(startDate)) return false;
        if (endDate && new Date(log.timestamp) > new Date(endDate)) return false;
        
        // Filter by confidence
        if (minConfidence && log.confidence < minConfidence) return false;
        
        // Filter by tags
        if (tags.length > 0 && log.tags) {
          const hasTag = tags.some(tag => log.tags.includes(tag));
          if (!hasTag) return false;
        }
        
        return true;
      });

      // Sort by timestamp (newest first)
      filteredLogs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

      // Apply pagination
      const paginatedLogs = filteredLogs.slice(offset, offset + limit);

      return {
        logs: paginatedLogs,
        total: filteredLogs.length,
        offset,
        limit,
        hasMore: offset + limit < filteredLogs.length
      };
    } catch (error) {
      console.error('Failed to get filtered logs:', error);
      throw error;
    }
  }

  /**
   * Get analytics from logs
   * @returns {Object} Analytics data
   */
  async getAnalytics() {
    try {
      const logs = await this.readLogs();
      
      const analytics = {
        totalLogs: logs.length,
        agentStats: {},
        confidenceStats: {
          high: 0, // > 0.7
          medium: 0, // 0.4 - 0.7
          low: 0 // < 0.4
        },
        rewardStats: {
          positive: 0,
          neutral: 0,
          negative: 0
        },
        timeRange: {
          earliest: null,
          latest: null
        }
      };

      logs.forEach(log => {
        // Agent stats
        if (!analytics.agentStats[log.agent]) {
          analytics.agentStats[log.agent] = 0;
        }
        analytics.agentStats[log.agent]++;

        // Confidence stats
        if (log.confidence > 0.7) analytics.confidenceStats.high++;
        else if (log.confidence >= 0.4) analytics.confidenceStats.medium++;
        else analytics.confidenceStats.low++;

        // Reward stats
        if (log.reward > 0) analytics.rewardStats.positive++;
        else if (log.reward < 0) analytics.rewardStats.negative++;
        else analytics.rewardStats.neutral++;

        // Time range
        const logTime = new Date(log.timestamp);
        if (!analytics.timeRange.earliest || logTime < analytics.timeRange.earliest) {
          analytics.timeRange.earliest = logTime;
        }
        if (!analytics.timeRange.latest || logTime > analytics.timeRange.latest) {
          analytics.timeRange.latest = logTime;
        }
      });

      return analytics;
    } catch (error) {
      console.error('Failed to get analytics:', error);
      throw error;
    }
  }
}

// Singleton instance
const bhivLogger = new BHIVLogger();

module.exports = {
  BHIVLogger,
  logger: bhivLogger
};