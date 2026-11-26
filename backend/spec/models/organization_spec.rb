require "rails_helper"

RSpec.describe Organization, type: :model do
  it "persists a valid organization with pending status and USD by default" do
    organization = create(:organization)

    expect(organization.reload).to have_attributes(
      name: "ComplyHR Demo",
      slug: "complyhr-demo",
      industry: "Technology",
      country_code: "PK",
      status: "pending",
      reporting_currency: "USD",
      status_changed_at: nil,
      created_at: be_present,
      updated_at: be_present
    )
  end

  %i[name industry country_code reporting_currency status].each do |attribute|
    it "requires #{attribute}" do
      organization = build(:organization, attribute => nil)

      expect(organization).not_to be_valid
      expect(organization.errors[attribute]).to be_present
    end
  end

  %i[name industry country_code reporting_currency status].each do |attribute|
    it "rejects whitespace-only #{attribute}" do
      organization = build(:organization, attribute => " \t ")

      expect(organization).not_to be_valid
      expect(organization.errors[attribute]).to be_present
    end
  end

  { name: 150, slug: 80, industry: 100 }.each do |attribute, limit|
    it "rejects #{attribute} longer than #{limit} characters" do
      organization = build(:organization, slug: "organization", attribute => "a" * (limit + 1))

      expect(organization).not_to be_valid
      expect(organization.errors[attribute]).to be_present
    end
  end

  it "stores canonical slugs and country codes with trimmed organization details" do
    organization = create(:organization, name: " Acme, Inc. ", industry: " Retail ", country_code: " us ")

    expect(organization.reload).to have_attributes(name: "Acme, Inc.", industry: "Retail", slug: "acme-inc", country_code: "US")
  end

  it "rejects malformed slugs" do
    organization = build(:organization, slug: "acme_team")

    expect(organization).not_to be_valid
    expect(organization.errors[:slug]).to be_present
  end

  it "rejects another organization with the same explicit slug" do
    create(:organization, slug: "acme")
    duplicate = build(:organization, slug: "acme")

    expect(duplicate).not_to be_valid
    expect(duplicate.errors[:slug]).to be_present
  end

  it "allows different organizations to share a name" do
    first = create(:organization, name: "Acme Technologies")
    second = create(:organization, name: first.name)

    expect(first.slug).to eq("acme-technologies")
    expect(second.slug).to start_with("acme-technologies-")
    expect(second.slug).not_to eq(first.slug)
  end

  it "transliterates accents and separates words in generated slugs" do
    organization = create(:organization, name: "Café_R&D!")

    expect(organization.slug).to eq("cafe-r-d")
  end

  it "assigns a URL-safe slug if the name cannot be transliterated" do
    organization = create(:organization, name: "東京")

    expect(organization.slug).to match(/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/)
  end

  it "retains the original slug when the organization is renamed" do
    organization = create(:organization, name: "Acme Technologies")

    organization.update!(name: "Other Technologies")

    expect(organization.reload.slug).to eq("acme-technologies")
  end

  it "keeps long generated slugs and collision suffixes within the slug validation rules" do
    name = "#{'a' * 42} #{'b' * 36} #{'c' * 40}"
    first = create(:organization, name: name)
    second = create(:organization, name: name)

    [ first.slug, second.slug ].each do |slug|
      expect(slug.length).to be <= 80
      expect(slug).to match(/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/)
    end
    expect(second.slug).not_to eq(first.slug)
  end

  it "rejects an unassigned alpha-2 country code" do
    organization = build(:organization, country_code: "ZZ")

    expect(organization).not_to be_valid
    expect(organization.errors[:country_code]).to be_present
  end

  it "rejects a country code supplied in alpha-3 form" do
    organization = build(:organization, country_code: "USA")

    expect(organization).not_to be_valid
    expect(organization.errors[:country_code]).to be_present
  end

  %w[USD EUR GBP PKR JPY].each do |currency|
    it "accepts #{currency} as the reporting currency" do
      organization = create(:organization, reporting_currency: currency)

      expect(organization.reload.reporting_currency).to eq(currency)
    end
  end

  it "formats money as an exact decimal string at the reporting currency scale" do
    organization = build(:organization, reporting_currency: "USD")

    expect(organization.format_money(BigDecimal("999999999999.99"))).to eq("999999999999.99")
    expect(organization.format_money(BigDecimal("85000.5"))).to eq("85000.50")
    expect(organization.format_money(BigDecimal("0.005"))).to eq("0.01")
    expect(organization.format_money(BigDecimal("12"))).to eq("12.00")
    organization.reporting_currency = "JPY"
    expect(organization.format_money(BigDecimal("8500000"))).to eq("8500000")
    expect(organization.format_money(BigDecimal("2.5"))).to eq("3")
  end

  it "rejects a valid currency code outside the supported list" do
    organization = build(:organization, reporting_currency: "CAD")

    expect(organization).not_to be_valid
    expect(organization.errors[:reporting_currency]).to be_present
  end

  it "normalizes reporting currency independently of the organization's country" do
    organization = create(:organization, country_code: " pk ", reporting_currency: " usd ")

    expect(organization.reload).to have_attributes(country_code: "PK", reporting_currency: "USD")
  end

  %w[pending active rejected suspended].each do |status|
    it "accepts #{status} as an organization status" do
      organization = create(:organization, status: status)

      expect(organization.reload.status).to eq(status)
    end
  end

  it "rejects an unknown lifecycle status" do
    organization = build(:organization, status: "archived")

    expect(organization).not_to be_valid
    expect(organization.errors[:status]).to be_present
  end

  describe "database integrity" do
    let(:organization) { create(:organization) }

    %i[name slug industry country_code reporting_currency status].each do |attribute|
      it "rejects a null #{attribute} without model validation" do
        expect { write_to_database(attribute, nil) }.to raise_error(ActiveRecord::NotNullViolation)
      end
    end

    it "rejects a duplicate slug without model validation" do
      existing = create(:organization)

      expect { write_to_database(:slug, existing.slug) }.to raise_error(ActiveRecord::RecordNotUnique)
    end

    def write_to_database(attribute, value)
      id = organization.id
      Organization.with_connection do |connection|
        column = connection.quote_column_name(attribute)
        connection.execute("UPDATE organizations SET #{column} = #{connection.quote(value)} WHERE id = #{id}")
      end
    end
  end
end
