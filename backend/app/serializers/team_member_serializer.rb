class TeamMemberSerializer
  def self.call(user)
    role = user.role
    {
      id: user.id,
      first_name: user.first_name,
      last_name: user.last_name,
      email_address: user.email_address,
      role: role && { id: role.id, name: role.name },
      status: user.status,
      verified: user.verified_at?,
      created_at: user.created_at
    }
  end
end
