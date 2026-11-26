module Authentication::CredentialToken
  MAX_BYTES = 4096

  # Only a non-empty string of bounded size is worth verifying as a signed link token.
  def self.well_formed?(token)
    token.is_a?(String) && token.bytesize.between?(1, MAX_BYTES)
  end
end
