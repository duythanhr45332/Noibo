const UpdateUser = require('./UpdateUser');

describe('UpdateUser Use Case', () => {
  it('updates user info and records audit log', async () => {
    const existing = {
      user_id: 'u-am-1',
      username: 'thao.am',
      full_name: 'Thảo AM',
      department: 'Sales',
      role: 'AM',
    };
    const userRepository = {
      findById: jest.fn().mockResolvedValue(existing),
      countActiveByRole: jest.fn().mockResolvedValue(1),
      update: jest.fn().mockResolvedValue({
        ...existing,
        full_name: 'Thảo Senior AM',
        department: 'Enterprise AM',
        role: 'BOD',
        toSafeObject() {
          return this;
        },
      }),
    };
    const auditLogRepository = { create: jest.fn().mockResolvedValue({}) };
    const useCase = new UpdateUser({ userRepository, auditLogRepository });

    const res = await useCase.execute('u-am-1', {
      full_name: 'Thảo Senior AM',
      department: 'Enterprise AM',
      role: 'BOD',
      actorId: 'admin-1',
    });

    expect(res.role).toBe('BOD');
    expect(auditLogRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        entity_name: 'users',
        entity_id: 'u-am-1',
        action: 'UPDATE_USER',
      })
    );
  });

  it('prevents self-demotion of an ADMIN user', async () => {
    const userRepository = {
      findById: jest.fn().mockResolvedValue({
        user_id: 'admin-1',
        role: 'ADMIN',
      }),
    };
    const useCase = new UpdateUser({ userRepository });

    await expect(
      useCase.execute('admin-1', {
        role: 'AM',
        actorId: 'admin-1',
      })
    ).rejects.toMatchObject({ status: 400, field: 'role' });
  });

  it('prevents demoting the last active ADMIN user', async () => {
    const userRepository = {
      findById: jest.fn().mockResolvedValue({
        user_id: 'admin-1',
        role: 'ADMIN',
      }),
      countActiveByRole: jest.fn().mockResolvedValue(1),
    };
    const useCase = new UpdateUser({ userRepository });

    await expect(
      useCase.execute('admin-1', {
        role: 'BOD',
        actorId: 'bod-1',
      })
    ).rejects.toMatchObject({ status: 400, field: 'role' });
  });

  it('blocks non-ADMIN roles (e.g. BOD) from resetting password via UpdateUser', async () => {
    const userRepository = {
      findById: jest.fn().mockResolvedValue({
        user_id: 'u-am-1',
        username: 'thao.am',
        role: 'AM',
      }),
      update: jest.fn(),
    };
    const useCase = new UpdateUser({ userRepository });

    await expect(
      useCase.execute('u-am-1', {
        new_password: 'NewPassword@123',
        actorId: 'bod-1',
        actorRole: 'BOD',
      })
    ).rejects.toMatchObject({ status: 403, field: 'new_password' });
    expect(userRepository.update).not.toHaveBeenCalled();
  });

  it('allows ADMIN role to reset user password via UpdateUser', async () => {
    const existing = {
      user_id: 'u-am-1',
      username: 'thao.am',
      full_name: 'Thảo AM',
      department: 'Sales',
      role: 'AM',
    };
    const userRepository = {
      findById: jest.fn().mockResolvedValue(existing),
      update: jest.fn().mockResolvedValue({
        ...existing,
        toSafeObject() {
          return this;
        },
      }),
    };
    const auditLogRepository = { create: jest.fn().mockResolvedValue({}) };
    const useCase = new UpdateUser({ userRepository, auditLogRepository });

    await useCase.execute('u-am-1', {
      new_password: 'StrongPassword@123',
      actorId: 'admin-1',
      actorRole: 'ADMIN',
    });

    expect(userRepository.update).toHaveBeenCalledWith(
      'u-am-1',
      expect.objectContaining({ password_hash: expect.any(String) })
    );
    expect(auditLogRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UPDATE_USER_AND_RESET_PASSWORD' })
    );
  });

  it('blocks non-ADMIN role from changing own password via ChangePassword use case', async () => {
    const ChangePassword = require('./ChangePassword');
    const userRepository = {
      findById: jest.fn().mockResolvedValue({
        user_id: 'u-am-1',
        role: 'AM',
        password_hash: 'hash',
      }),
      updatePassword: jest.fn(),
    };
    const changePassword = new ChangePassword({ userRepository });

    await expect(
      changePassword.execute({
        user_id: 'u-am-1',
        old_password: 'OldPassword123',
        new_password: 'NewPassword123',
      })
    ).rejects.toMatchObject({ status: 403, field: 'role' });
    expect(userRepository.updatePassword).not.toHaveBeenCalled();
  });
});
