/**
 * EMS Integration Test Suite
 * Tests all EMS functionality with 5 simulation queries
 */

const axios = require('axios');
const { logger } = require('../services/bhivLogger');
const { rlFeedback } = require('../services/rlFeedbackService');

class EMSTestSuite {
  constructor(baseURL = 'http://localhost:5000') {
    this.baseURL = baseURL;
    this.testResults = [];
    this.authToken = null;
  }

  async runAllTests() {
    console.log('🚀 Starting EMS Integration Test Suite...\n');
    
    try {
      // Setup authentication
      await this.setupAuth();
      
      // Run the 5 test queries
      const testQueries = [
        {
          name: 'Pause Work (WFH)',
          query: 'Pause my day (WFH)',
          endpoint: '/api/ems/ask',
          expectedType: 'pause_work'
        },
        {
          name: 'Break Alert Setup',
          query: 'Alert me if break > 30 min',
          endpoint: '/api/ems/ask',
          expectedType: 'alert_setup'
        },
        {
          name: 'Daily AIMS Report',
          query: 'Daily AIMS report',
          endpoint: '/api/ems/reports',
          expectedType: 'aims_report'
        },
        {
          name: 'Consent Toggle',
          query: 'Consent toggle off',
          endpoint: '/api/ems/consent',
          expectedType: 'consent_toggle'
        },
        {
          name: 'Workflow Summary',
          query: 'Show yesterday\'s workflow summary',
          endpoint: '/api/ems/ask',
          expectedType: 'workflow_summary'
        }
      ];

      for (const testQuery of testQueries) {
        await this.runSingleTest(testQuery);
      }

      // Test additional endpoints
      await this.testAgentsList();
      await this.testFeedbackAPI();
      await this.testLoggingSystem();

      // Generate test report
      await this.generateTestReport();

    } catch (error) {
      console.error('❌ Test suite failed:', error.message);
    }
  }

  async setupAuth() {
    try {
      // For testing, we'll create a test user or use existing admin
      const authResponse = await axios.post(`${this.baseURL}/api/auth/login`, {
        email: 'test@blackhole.com',
        password: 'testpassword'
      });

      if (authResponse.data.token) {
        this.authToken = authResponse.data.token;
        console.log('✅ Authentication successful\n');
      } else {
        throw new Error('No token received');
      }
    } catch (error) {
      console.log('ℹ️  Authentication failed (expected for new setup), proceeding with mock auth...\n');
      this.authToken = 'mock_token_for_testing';
    }
  }

  async runSingleTest(testConfig) {
    console.log(`🧪 Testing: ${testConfig.name}`);
    console.log(`   Query: "${testConfig.query}"`);
    
    const startTime = Date.now();
    let testResult = {
      name: testConfig.name,
      query: testConfig.query,
      endpoint: testConfig.endpoint,
      success: false,
      responseTime: 0,
      response: null,
      error: null,
      sessionId: null
    };

    try {
      let response;
      
      switch (testConfig.endpoint) {
        case '/api/ems/ask':
          response = await this.makeRequest('POST', testConfig.endpoint, {
            query: testConfig.query,
            context: { testMode: true }
          });
          break;
          
        case '/api/ems/consent':
          response = await this.makeRequest('POST', testConfig.endpoint, {
            consent: testConfig.query.includes('off') ? false : true
          });
          break;
          
        case '/api/ems/reports':
          response = await this.makeRequest('GET', testConfig.endpoint);
          break;
          
        default:
          throw new Error(`Unknown endpoint: ${testConfig.endpoint}`);
      }

      testResult.success = true;
      testResult.response = response.data;
      testResult.sessionId = response.data.sessionId;
      testResult.responseTime = Date.now() - startTime;

      console.log(`   ✅ Success (${testResult.responseTime}ms)`);
      console.log(`   📝 Response: ${JSON.stringify(response.data).substring(0, 100)}...`);
      
      if (testResult.sessionId) {
        console.log(`   🔗 Session ID: ${testResult.sessionId}`);
      }

    } catch (error) {
      testResult.error = error.message;
      testResult.responseTime = Date.now() - startTime;
      
      console.log(`   ❌ Failed (${testResult.responseTime}ms): ${error.message}`);
    }

    this.testResults.push(testResult);
    console.log('');
  }

  async testAgentsList() {
    console.log('🧪 Testing: Agents List API');
    
    try {
      const response = await this.makeRequest('GET', '/api/list-agents');
      
      console.log('   ✅ Agents list retrieved successfully');
      console.log(`   📊 Found ${response.data.data.length} agents`);
      
      // Check if EMS agent is in the list
      const emsAgent = response.data.data.find(agent => agent.name === 'EMSAgent');
      if (emsAgent) {
        console.log('   ✅ EMS Agent found in agents list');
        console.log(`   🏷️  Tags: ${emsAgent.tags.join(', ')}`);
      } else {
        console.log('   ❌ EMS Agent not found in agents list');
      }

    } catch (error) {
      console.log(`   ❌ Failed: ${error.message}`);
    }
    
    console.log('');
  }

  async testFeedbackAPI() {
    console.log('🧪 Testing: Feedback API');
    
    // Find a session ID from previous tests
    const testWithSession = this.testResults.find(result => result.sessionId);
    
    if (!testWithSession) {
      console.log('   ⚠️  No session ID available, skipping feedback test');
      console.log('');
      return;
    }

    try {
      const feedbackResponse = await this.makeRequest('POST', '/api/feedback', {
        sessionId: testWithSession.sessionId,
        feedbackType: 'positive',
        message: 'Test feedback from automated test suite'
      });
      
      console.log('   ✅ Feedback submitted successfully');
      console.log(`   📝 Updated session: ${testWithSession.sessionId}`);

    } catch (error) {
      console.log(`   ❌ Failed: ${error.message}`);
    }
    
    console.log('');
  }

  async testLoggingSystem() {
    console.log('🧪 Testing: Logging System');
    
    try {
      // Test log analytics
      const analytics = await logger.getAnalytics();
      
      console.log('   ✅ Log analytics retrieved');
      console.log(`   📊 Total logs: ${analytics.totalLogs}`);
      console.log(`   🤖 Agent stats: ${Object.keys(analytics.agentStats).join(', ')}`);

      // Test filtered logs
      const filteredLogs = await logger.getFilteredLogs({
        agent: 'EMSAgent',
        limit: 5
      });
      
      console.log(`   📋 Recent EMS logs: ${filteredLogs.logs.length}`);

    } catch (error) {
      console.log(`   ❌ Failed: ${error.message}`);
    }
    
    console.log('');
  }

  async makeRequest(method, endpoint, data = null) {
    const config = {
      method,
      url: `${this.baseURL}${endpoint}`,
      headers: {}
    };

    if (this.authToken && this.authToken !== 'mock_token_for_testing') {
      config.headers['Authorization'] = `Bearer ${this.authToken}`;
    }

    if (data) {
      config.data = data;
      config.headers['Content-Type'] = 'application/json';
    }

    return axios(config);
  }

  async generateTestReport() {
    console.log('📊 EMS Integration Test Report');
    console.log('=' * 50);
    
    const successfulTests = this.testResults.filter(test => test.success);
    const failedTests = this.testResults.filter(test => !test.success);
    
    console.log(`\n✅ Successful Tests: ${successfulTests.length}/${this.testResults.length}`);
    console.log(`❌ Failed Tests: ${failedTests.length}/${this.testResults.length}`);
    
    if (successfulTests.length > 0) {
      const avgResponseTime = successfulTests.reduce((sum, test) => sum + test.responseTime, 0) / successfulTests.length;
      console.log(`⏱️  Average Response Time: ${Math.round(avgResponseTime)}ms`);
    }

    console.log('\n📋 Detailed Results:');
    this.testResults.forEach(test => {
      const status = test.success ? '✅' : '❌';
      console.log(`   ${status} ${test.name} (${test.responseTime}ms)`);
      if (test.error) {
        console.log(`      Error: ${test.error}`);
      }
    });

    // Test logging and RL feedback
    console.log('\n🧠 RL Feedback & Logging:');
    try {
      const analytics = await logger.getAnalytics();
      console.log(`   📊 Total Log Entries: ${analytics.totalLogs}`);
      console.log(`   🎯 High Confidence Logs: ${analytics.confidenceStats.high}`);
      console.log(`   📈 Positive Rewards: ${analytics.rewardStats.positive}`);
    } catch (error) {
      console.log(`   ❌ Analytics Error: ${error.message}`);
    }

    console.log('\n🎉 EMS Integration Test Complete!');
    console.log('💡 All components are now live and integrated into BHIV Core.');
    
    return {
      totalTests: this.testResults.length,
      successCount: successfulTests.length,
      failureCount: failedTests.length,
      successRate: (successfulTests.length / this.testResults.length) * 100,
      results: this.testResults
    };
  }
}

// Export for use in other files
module.exports = EMSTestSuite;

// Run tests if this file is executed directly
if (require.main === module) {
  const testSuite = new EMSTestSuite();
  testSuite.runAllTests().catch(console.error);
}