# User & Role Management Guide

## Overview
This application now features a streamlined authentication system with comprehensive user and role management capabilities.

## Key Changes

### 1. Removed Signup Page
- **Signup functionality has been removed** from the application
- Only administrators can create new users through the User Management page
- This ensures controlled access and better security

### 2. Sign In
- **Access URL**: `/signin`
- **Default Admin Credentials**:
  - Email: `admin@peevee.com`
  - Password: `Admin@123`
  
⚠️ **Important**: Change the default admin password immediately after first login!

## User Management

### Accessing User Management
1. Sign in as an administrator
2. Navigate to **User Management** from the sidebar
3. You'll see a list of all users with their roles and statuses

### Creating New Users
1. Click the **"Add User"** button in the top right
2. Fill in the required information:
   - **Name**: Full name of the user
   - **Email**: Email address (used for login)
   - **Password**: Initial password for the user
   - **Role**: Select from available roles (Administrator, Manager, Operator, Viewer)
   - **Status**: Active (default)
3. Click **"Create"** to add the user

### Editing Users
1. Click the **three-dot menu** (⋮) next to any user
2. Select **"Edit Details"**
3. You can modify:
   - Name
   - Role
   - Status (Active/Inactive)
4. Click **"Update"** to save changes

**Note**: Email addresses cannot be changed after user creation for security reasons.

### Deleting Users
1. Click the **three-dot menu** (⋮) next to the user
2. Select **"Delete User"**
3. Confirm the deletion

### User Status
- **Active**: User can sign in and access the system
- **Inactive**: User is disabled and cannot sign in

## Role Management

### Accessing Role Management
1. Sign in as an administrator
2. Navigate to **Role Management** from the sidebar

### Default Roles
The system comes with four pre-configured roles:
1. **Administrator**: Full system access
2. **Manager**: Production management access
3. **Operator**: Machine operation access
4. **Viewer**: Read-only access

### Creating Custom Roles
1. Enter a role name in the **"New Role"** input field
2. Click the **+** button
3. The new role will appear in the roles list

### Configuring Role Permissions
1. Select a role from the left sidebar
2. You'll see a permissions matrix showing all available pages
3. For each page, you can grant:
   - **View**: Ability to see the page
   - **Edit**: Ability to modify data
   - **Delete**: Ability to delete records
4. Check/uncheck the appropriate permissions
5. Click **"Save Changes"** to apply

### Syncing Pages
If new pages are added to the application:
1. Click the **"Sync Pages"** button in the top right
2. This will update the permissions matrix with any new routes

### Deleting Roles
1. Click the **trash icon** (🗑️) next to the role name
2. Confirm the deletion

**Warning**: Deleting a role may affect users assigned to that role.

## Permission System

### How Permissions Work
- **View**: Users can see the page and read data
- **Edit**: Users can modify existing records
- **Delete**: Users can remove records

### Permission Hierarchy
- Permissions are cumulative (Edit usually requires View)
- Administrator role always has full permissions
- Permissions are checked on both frontend and backend

## Best Practices

### User Management
1. **Use Strong Passwords**: Require users to use complex passwords
2. **Regular Audits**: Review user list regularly and remove inactive users
3. **Principle of Least Privilege**: Assign minimum necessary permissions
4. **Status Management**: Use Inactive status instead of deleting users to maintain audit trails

### Role Management
1. **Role Naming**: Use clear, descriptive role names
2. **Permission Reviews**: Regularly review and update role permissions
3. **Custom Roles**: Create specific roles for different departments or functions
4. **Documentation**: Document what each custom role is intended for

## Security Features

### Authentication
- Passwords are hashed using SHA256
- Session management via localStorage
- Protected routes require authentication

### Authorization
- Role-based access control (RBAC)
- Page-level permissions
- Action-level permissions (View, Edit, Delete)

### Audit Trail
- User creation timestamps
- Last active tracking
- Status change tracking

## Troubleshooting

### Cannot Sign In
1. Verify email and password are correct
2. Check if user status is "Active"
3. Ensure backend API is running
4. Check browser console for errors

### Cannot Create Users
1. Verify you're signed in as Administrator
2. Check all required fields are filled
3. Ensure email is unique
4. Verify backend API connectivity

### Permissions Not Working
1. Click "Sync Pages" in Role Management
2. Verify role permissions are saved
3. User may need to sign out and sign in again
4. Check browser console for permission errors

## API Endpoints

### Authentication
- `POST /api/Auth/login` - User login
- `POST /api/Auth/register` - Create new user (admin only)

### Users
- `GET /api/Users` - List all users
- `GET /api/Users/{id}` - Get user details
- `PUT /api/Users/{id}` - Update user
- `DELETE /api/Users/{id}` - Delete user

### Roles
- `GET /api/Roles` - List all roles
- `POST /api/Roles` - Create role
- `DELETE /api/Roles/{id}` - Delete role
- `POST /api/Roles/Permissions` - Save role permissions

### Pages
- `GET /api/Pages` - List all pages
- `POST /api/Pages/Sync` - Sync pages from routes

## Database Schema

### Users Table
- UserId (PK)
- Name
- Email (Unique)
- PasswordHash
- RoleId (FK)
- Status
- CreatedAt
- LastActive

### Roles Table
- RoleId (PK)
- Name (Unique)
- Description

### RolePermissions Table
- PermissionId (PK)
- RoleId (FK)
- AppPageId (FK)
- CanView
- CanEdit
- CanDelete

### AppPages Table
- PageId (PK)
- Name
- Route (Unique)

## Support

For technical issues or questions:
1. Check this documentation
2. Review the troubleshooting section
3. Contact your system administrator
4. Check application logs for detailed error messages
