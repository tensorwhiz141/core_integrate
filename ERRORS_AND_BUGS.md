# Errors and Bugs Documentation

This document consolidates all known errors and bugs in the Nisarg Core Integrate project, based on the existing documentation and code analysis.

## 🐛 Known Issues and Bugs

### 1. Client-Side Errors

#### 1.1 CompletedTasksStats.jsx Error
**Error**: `TypeError: departments.map is not a function`

**Description**: The departments API response format was inconsistent - sometimes returning an array directly, sometimes wrapped in a success/data structure.

**Root Cause**: Inconsistent API response handling in the frontend component.

**Status**: ✅ **Fixed**

**Fix Applied**:
- Added robust response format handling
- Added safety checks to ensure departments is always an array before calling `.map()`
- Added console logging to debug response formats
- Added division by zero protection for percentage calculations

#### 1.2 Progress Information Not Visible in All Aims
**Description**: User progress updates weren't showing in the All Aims view.

**Status**: ✅ **Fixed**

**Fix Applied**:
- Created `aimSync.js` utility for seamless data synchronization
- Enhanced the Aim model display to show progress notes, achievements, and blockers
- Added progress percentage display with visual indicators
- Added work session information sections

### 2. Server-Side Errors

#### 2.1 Mongoose Duplicate Schema Index Warnings
**Description**: Multiple models had duplicate indexes defined both as individual field indexes and compound indexes.

**Files Affected**:
- `server/models/ScreenCapture.js`
- `server/models/MonitoringAlert.js`
- `server/models/EmployeeActivity.js`

**Status**: ✅ **Fixed**

**Solution**: Removed individual field indexes where compound indexes already covered the same fields.

#### 2.2 ObjectId Constructor Errors
**Error**: `TypeError: Class constructor ObjectId cannot be invoked without 'new'`

**Description**: Missing `new` keyword when creating ObjectId instances causing runtime errors.

**Files Affected**:
- `server/models/Leave.js`
- `server/models/MonitoringAlert.js`
- `server/models/ScreenCapture.js`
- `server/routes/attendance.js`

**Status**: ✅ **Fixed**

**Solution**: Added `new` keyword before all `mongoose.Types.ObjectId()` calls.

#### 2.3 WorkSession Timing Validation Error
**Error**: `Error: End time cannot be before start time`

**Description**: End time was being set before or at the same time as start time, causing validation errors.

**File Affected**: `server/models/WorkSession.js`

**Status**: ✅ **Fixed**

**Solution**: Enhanced validation to automatically adjust end time to be at least 1 minute after start time for edge cases.

### 3. Data Synchronization Issues

#### 3.1 Work Session Hours Showing 0
**Description**: Work session hours not being captured properly from attendance data due to missing synchronization between Attendance model and Aim model.

**Status**: ✅ **Fixed**

**Solutions Implemented**:
- Created `server/routes/enhancedAims.js` with enhanced API for aims with progress and attendance data
- Updated `AllAims.jsx` to use new enhanced API endpoint
- Shows actual work session hours from attendance data

#### 3.2 Location Popup for Start Day
**Description**: Users needed location confirmation popup with office validation for accurate work location tracking.

**Status**: ✅ **Fixed**

**Solutions Implemented**:
- Created `LocationConfirmationDialog` component for location popup
- Implemented office radius checking (100m from office coordinates)
- Added GPS location detection and validation
- Added visual indicators for office/WFH options

## 🚨 Potential Issues to Monitor

### 1. Database Performance
- **Concern**: Multiple database queries in enhanced aims API may impact performance
- **Monitoring**: Watch for slow query warnings in production logs
- **Mitigation**: Consider implementing caching for frequently accessed data

### 2. Geolocation Accuracy
- **Concern**: GPS accuracy may vary based on device and environment
- **Monitoring**: Track location validation failures in logs
- **Mitigation**: Implement fallback mechanisms for location detection

### 3. Data Synchronization
- **Concern**: Real-time synchronization between multiple data models
- **Monitoring**: Watch for data inconsistency reports
- **Mitigation**: Implement robust error handling and retry mechanisms

## 📊 Error Impact Assessment

### High Impact Issues (Fixed)
1. **ObjectId Constructor Errors** - Could cause application crashes
2. **WorkSession Timing Validation** - Could prevent users from ending work sessions
3. **Work Session Hours Showing 0** - Critical for attendance tracking

### Medium Impact Issues (Fixed)
1. **Mongoose Duplicate Index Warnings** - Performance degradation
2. **departments.map Error** - UI component failure
3. **Progress Information Not Visible** - Loss of critical functionality

### Low Impact Issues (Fixed)
1. **Location Popup Enhancement** - UX improvement

## 🛠 Technical Debt

### 1. API Response Inconsistency
- **Issue**: Inconsistent response formats across different API endpoints
- **Recommendation**: Standardize API response format across all endpoints

### 2. Error Handling
- **Issue**: Some components lack comprehensive error handling
- **Recommendation**: Implement centralized error handling mechanism

### 3. Code Duplication
- **Issue**: Similar logic exists in multiple files (e.g., ObjectId handling)
- **Recommendation**: Create utility functions for common operations

## 📈 Monitoring Recommendations

1. **Watch server logs** for any remaining warnings or errors
2. **Monitor database performance** after deployment
3. **Track user feedback** on the enhanced location popup
4. **Verify work session tracking** accuracy with real usage
5. **Monitor API response times** for the enhanced aims endpoint

## 🎯 Next Steps

1. **Deploy fixes** to staging environment for testing
2. **Monitor logs** for any new errors after deployment
3. **Gather user feedback** on enhanced features
4. **Optimize database queries** based on performance metrics
5. **Document best practices** for future development

---
*This document was created to track and resolve issues in the Nisarg Core Integrate project. Last updated: 2025-10-30*