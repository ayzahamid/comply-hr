require "rails_helper"

RSpec.describe Demo::NameInput do
  let(:directory) { Pathname(Dir.mktmpdir) }

  after { FileUtils.remove_entry(directory) }

  def write_inputs(first: "Amina\nNoor\n", last: "Khan\nO'Hara\n")
    directory.join("first_names.txt").binwrite(first) if first
    directory.join("last_names.txt").binwrite(last) if last
  end

  it "loads the committed synthetic pools with their checksums" do
    input = described_class.load

    expect(input.first_names.size).to eq(500)
    expect(input.last_names.size).to eq(400)
    expect(input.first_names).to all(be_frozen)
    expect(input.first_names.uniq.size).to eq(500)
    expect(input.checksums).to eq(
      "first_names.txt" => "5175b3760b8645e13a0e1ca1f72afc4a3c9034b1e13057a435b1a51dc53c01c1",
      "last_names.txt" => "c9a4abe875cec556009e111b531bbfb587e0eb830450a0db6dcd2bd56cf9c49b"
    )
  end

  it "normalizes surrounding whitespace, CRLF line endings, and Unicode composition" do
    write_inputs(first: "  Amina \r\nZoé\r\n", last: "﻿Khan\n")

    input = described_class.load(directory: directory)

    expect(input.first_names).to eq([ "Amina", "Zoé" ])
    expect(input.last_names).to eq([ "Khan" ])
    expect(input.checksums["first_names.txt"]).to eq(Digest::SHA256.hexdigest("  Amina \r\nZoé\r\n"))
  end

  it "fails early with the file and line for missing or invalid input" do
    write_inputs(last: nil)
    expect { described_class.load(directory: directory) }
      .to raise_error(Demo::NameInput::InvalidError, /last_names\.txt is missing/)

    {
      "" => /first_names\.txt has no names/,
      "Amina\n\nNoor\n" => /first_names\.txt line 2 is blank/,
      "Amina\n#{"a" * 101}\n" => /first_names\.txt line 2 is longer than 100 characters/,
      "Amina\nAmina\n" => /first_names\.txt line 2 duplicates line 1/,
      "Amina\nNoor\t1\n" => /first_names\.txt line 2 contains unsupported characters/,
      "Amina\n\xFF\n".b => /first_names\.txt is not valid UTF-8/
    }.each do |content, message|
      write_inputs(first: content)
      expect { described_class.load(directory: directory) }.to raise_error(Demo::NameInput::InvalidError, message)
    end
  end
end
