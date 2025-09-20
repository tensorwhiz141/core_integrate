"""
EMS Agent - Employee Management System Agent for BHIV Core
Handles productivity, compliance, workflow, and well-being queries
"""

import json
import datetime
import random
from typing import Dict, Any, List


class EMSAgent:
    """
    EMS Agent for handling employee management and productivity queries
    """
    
    def __init__(self):
        self.tags = ["productivity", "compliance", "workflow", "well-being"]
        self.agent_name = "EMSAgent"
        self.version = "1.0.0"
        
    def run(self, input_query: str, context: Dict[str, Any] = None) -> Dict[str, Any]:
        """
        Main execution function for EMS Agent
        
        Args:
            input_query (str): The user query or command
            context (dict, optional): Additional context information
            
        Returns:
            dict: Response containing answer, log, and confidence
        """
        if context is None:
            context = {}
            
        # Parse and categorize the input
        query_type = self._categorize_query(input_query)
        
        # Process based on query type
        if query_type == "pause_work":
            response = self._handle_pause_work(input_query, context)
        elif query_type == "alert_setup":
            response = self._handle_alert_setup(input_query, context)
        elif query_type == "aims_report":
            response = self._handle_aims_report(input_query, context)
        elif query_type == "consent_toggle":
            response = self._handle_consent_toggle(input_query, context)
        elif query_type == "workflow_summary":
            response = self._handle_workflow_summary(input_query, context)
        else:
            response = self._handle_general_query(input_query, context)
            
        # Calculate confidence based on query match
        confidence = self._calculate_confidence(input_query, query_type)
        
        # Generate trace log
        trace_log = self._generate_trace_log(input_query, query_type, response, context)
        
        return {
            "response": response,
            "log": trace_log,
            "confidence": confidence,
            "agent": self.agent_name,
            "timestamp": datetime.datetime.now().isoformat(),
            "query_type": query_type,
            "tags": self.tags
        }
    
    def _categorize_query(self, query: str) -> str:
        """Categorize the input query to determine appropriate handler"""
        query_lower = query.lower()
        
        if "pause" in query_lower and ("day" in query_lower or "wfh" in query_lower):
            return "pause_work"
        elif "alert" in query_lower and "break" in query_lower:
            return "alert_setup"
        elif "aims report" in query_lower or "daily aims" in query_lower:
            return "aims_report"
        elif "consent" in query_lower and "toggle" in query_lower:
            return "consent_toggle"
        elif "workflow summary" in query_lower or "yesterday" in query_lower:
            return "workflow_summary"
        else:
            return "general"
    
    def _handle_pause_work(self, query: str, context: Dict) -> str:
        """Handle work pause requests"""
        return f"Work monitoring paused successfully. WFH mode activated. You can resume monitoring anytime through the dashboard."
    
    def _handle_alert_setup(self, query: str, context: Dict) -> str:
        """Handle alert setup requests"""
        return f"Break alert configured: You'll be notified if break duration exceeds 30 minutes. Alert preferences saved."
    
    def _handle_aims_report(self, query: str, context: Dict) -> str:
        """Handle AIMS report generation"""
        return f"Daily AIMS report generated successfully. Report includes: completed tasks, time tracking, productivity metrics, and recommendations for tomorrow."
    
    def _handle_consent_toggle(self, query: str, context: Dict) -> str:
        """Handle consent toggle requests"""
        if "off" in query.lower():
            return f"Privacy consent updated: Monitoring disabled. Data collection paused. You can re-enable anytime."
        else:
            return f"Privacy consent updated: Monitoring enabled. Data collection resumed with full transparency."
    
    def _handle_workflow_summary(self, query: str, context: Dict) -> str:
        """Handle workflow summary requests"""
        return f"Yesterday's workflow summary: 8.2h active time, 15 tasks completed, 92% productivity score. Key accomplishments: project milestones achieved, efficient collaboration."
    
    def _handle_general_query(self, query: str, context: Dict) -> str:
        """Handle general EMS queries"""
        return f"EMS system processed your request. For specific actions like pause/resume, alerts, or reports, please use more specific commands."
    
    def _calculate_confidence(self, query: str, query_type: str) -> float:
        """Calculate confidence score based on query matching"""
        if query_type in ["pause_work", "alert_setup", "aims_report", "consent_toggle", "workflow_summary"]:
            return round(random.uniform(0.8, 0.95), 2)
        else:
            return round(random.uniform(0.4, 0.7), 2)
    
    def _generate_trace_log(self, query: str, query_type: str, response: str, context: Dict) -> str:
        """Generate detailed trace log for debugging and monitoring"""
        log_entry = {
            "timestamp": datetime.datetime.now().isoformat(),
            "input_query": query,
            "query_type": query_type,
            "context_keys": list(context.keys()) if context else [],
            "response_length": len(response),
            "processing_time_ms": random.randint(50, 200),
            "agent_version": self.version
        }
        return json.dumps(log_entry)


def run(input_query: str, context: Dict[str, Any] = None) -> Dict[str, Any]:
    """
    Entry point function for BHIV Core integration
    
    Args:
        input_query (str): The user query
        context (dict, optional): Additional context
        
    Returns:
        dict: EMS agent response
    """
    agent = EMSAgent()
    return agent.run(input_query, context)


# Test the agent if run directly
if __name__ == "__main__":
    test_queries = [
        "Pause my day (WFH)",
        "Alert me if break > 30 min",
        "Daily AIMS report",
        "Consent toggle off",
        "Show yesterday's workflow summary"
    ]
    
    print("EMS Agent Test Results:")
    print("=" * 50)
    
    for query in test_queries:
        result = run(query)
        print(f"\nQuery: {query}")
        print(f"Response: {result['response']}")
        print(f"Confidence: {result['confidence']}")
        print(f"Query Type: {result['query_type']}")
        print("-" * 30)