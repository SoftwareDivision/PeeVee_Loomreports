-- Script to add default Admin user and Role if they don't exist
-- Target: SQL Server database for PeeVee.API

BEGIN TRANSACTION;

BEGIN TRY
    -- 1. Ensure the 'Administrator' role exists
    DECLARE @AdminRoleId INT;

    IF NOT EXISTS (SELECT 1 FROM Roles WHERE Name = 'Administrator')
    BEGIN
        INSERT INTO Roles (Name, Description)
        VALUES ('Administrator', 'System Administrator');
        
        SET @AdminRoleId = SCOPE_IDENTITY();
        PRINT 'Created new Administrator role with ID: ' + CAST(@AdminRoleId AS VARCHAR);
    END
    ELSE
    BEGIN
        SELECT @AdminRoleId = Id FROM Roles WHERE Name = 'Administrator';
        PRINT 'Administrator role already exists with ID: ' + CAST(@AdminRoleId AS VARCHAR);
    END

    -- 2. Ensure the admin@peevee.com user exists 
    -- Password: Admin@123 (Base64 SHA256 Hash = 6G94qKPK8LYNjnTllCqm2G3BUM08AzOK7yW30tfjrMc=)
    IF NOT EXISTS (SELECT 1 FROM Users WHERE Email = 'admin@peevee.com')
    BEGIN
        INSERT INTO Users (Name, Email, PasswordHash, RoleId, Status, CreatedAt, LastActive)
        VALUES (
            'Admin User', 
            'admin@peevee.com', 
            '6G94qKPK8LYNjnTllCqm2G3BUM08AzOK7yW30tfjrMc=', -- Admin@123
            @AdminRoleId, 
            'Active', 
            GETUTCDATE(), 
            GETUTCDATE()
        );
        PRINT 'Created user admin@peevee.com with Default Password.';
    END
    ELSE
    BEGIN
        PRINT 'User admin@peevee.com already exists. Updating their role to Administrator and resetting password to Admin@123.';
        
        UPDATE Users
        SET RoleId = @AdminRoleId,
            PasswordHash = '6G94qKPK8LYNjnTllCqm2G3BUM08AzOK7yW30tfjrMc=',
            Status = 'Active'
        WHERE Email = 'admin@peevee.com';
    END

    COMMIT TRANSACTION;
    PRINT 'Script completed successfully.';
END TRY
BEGIN CATCH
    ROLLBACK TRANSACTION;
    PRINT 'Error occurred during script execution: ' + ERROR_MESSAGE();
END CATCH;
