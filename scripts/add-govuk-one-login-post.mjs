import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const title =
  "Landlords: No GOV.UK One Login, No Online Property Registration!";

const slug = "landlords-govuk-one-login-property-registration";

const excerpt =
  "Landlords must have a GOV.UK One Login account before they can use the new Register Your Rental Property service. Here's how to set one up, what information to gather, and the North West dates — registration opens 15 May 2027, with a 14 August 2027 deadline.";

const content = `<p><strong>Have you set up your GOV.UK One Login account yet? You need to do this before you can start registering your rental property.</strong></p>
<p>A significant change is coming to the private rented sector, and landlords need to start preparing now.</p>
<p>Under the Government's new Renters' Rights Act requirements, private landlords in England will need to register themselves and their rental properties through the new <strong>Register Your Rental Property</strong> service.</p>
<p>But there is one important thing every landlord needs to know:</p>
<p><strong>You must have a GOV.UK One Login account before you can start the online registration process.</strong></p>
<p>If you haven't already created your account, we strongly recommend doing so now rather than leaving it until your property registration deadline approaches.</p>

<h2>What Is GOV.UK One Login?</h2>
<p>GOV.UK One Login is the Government's secure online sign-in system. It allows individuals to access a range of government services using one account.</p>
<p>It will be the gateway landlords use to access the new Register Your Rental Property service.</p>
<p>Without an account, you will not be able to access the online registration service.</p>

<h2>How Do You Set Up Your GOV.UK One Login Account?</h2>
<p>Setting up an account is relatively straightforward.</p>
<p>Simply visit the official Government website:</p>
<p><strong><a href="https://www.gov.uk/sign-in-one-login" target="_blank" rel="noopener noreferrer">https://www.gov.uk/sign-in-one-login</a></strong></p>
<p>Follow the instructions to create your account.</p>
<p>You will generally need:</p>
<ul>
<li>An email address that you can access.</li>
<li>A mobile phone number.</li>
<li>To create a secure password.</li>
<li>To follow the security and identity verification instructions.</li>
</ul>
<p>Make sure you use an email address that you regularly check, as this will be used to access your account and receive important communications.</p>

<h2>What Happens Once You Have Created Your Account?</h2>
<p>Once your GOV.UK One Login is established, you can access the Register Your Rental Property service and begin the registration process when it opens for your region.</p>
<p>You should start gathering the following information:</p>
<ul>
<li>Your personal details and contact information.</li>
<li>The full address of each rental property.</li>
<li>Property type and number of bedrooms.</li>
<li>Ownership and management information.</li>
<li>Details of any letting agent or property manager.</li>
<li>Tenancy and rental information.</li>
<li>Gas safety certificate details, where applicable.</li>
<li>Electrical safety certificate details.</li>
<li>Energy Performance Certificate (EPC) information.</li>
<li>Relevant property licensing information.</li>
</ul>
<p>Your letting agent or property manager may be able to help you gather some of this information, but landlords remain responsible for ensuring their properties are registered.</p>

<h2>When Do Landlords Need to Register?</h2>
<p>The Government is introducing the registration service on a regional basis across England.</p>
<p>For landlords in the North West, registration opens on <strong>15 May 2027</strong>, with a deadline of <strong>14 August 2027</strong> for properties covered by the registration requirement.</p>
<p>Other regions have different registration dates, so check the deadline that applies to your property.</p>

<h2>What If You Own More Than One Rental Property?</h2>
<p>If you own multiple rental properties, you will need to register each relevant property.</p>
<p>The registration fee is £65 per property annually.</p>
<p>It is important to make sure you have the correct information available for every property in your portfolio.</p>

<h2>Can My Letting Agent Do This for Me?</h2>
<p>Your letting agent or property manager may be able to help you gather the necessary property and tenancy information.</p>
<p>However, landlords should not assume that their agent will automatically complete the registration on their behalf.</p>
<p>You will need to access the service using your GOV.UK One Login and take responsibility for ensuring the registration requirements are met.</p>

<h2>Don't Leave It Until the Last Minute!</h2>
<p>The introduction of the Renters' Rights Act represents a significant change for private landlords.</p>
<p>Our advice is simple:</p>
<p><strong>Step 1:</strong> Set up your GOV.UK One Login account.</p>
<p><strong>Step 2:</strong> Make sure you can successfully access your account.</p>
<p><strong>Step 3:</strong> Start gathering the information and documentation for each rental property.</p>
<p><strong>Step 4:</strong> Be ready to register when the service opens for your region.</p>
<p>Taking these simple steps now will help you avoid unnecessary delays and make the registration process much easier.</p>

<h2>Your First Action as a Landlord Should Be to Set Up Your GOV.UK One Login Account!</h2>
<p><strong>Create your account here:</strong><br><a href="https://www.gov.uk/sign-in-one-login" target="_blank" rel="noopener noreferrer">https://www.gov.uk/sign-in-one-login</a></p>
<p><strong>Register your rental property:</strong><br><a href="https://www.gov.uk/register-your-rental-property" target="_blank" rel="noopener noreferrer">https://www.gov.uk/register-your-rental-property</a></p>
<p><em>Please note: This article relates to the new private rented property registration requirements in England. Scotland, Wales and Northern Ireland have separate landlord registration arrangements.</em></p>`;

const { data: existing } = await supabase
  .from("blog_posts")
  .select("id, slug")
  .eq("slug", slug)
  .maybeSingle();

if (existing) {
  console.log(`Post with slug "${slug}" already exists (id: ${existing.id}). Aborting.`);
  process.exit(1);
}

const { data, error } = await supabase
  .from("blog_posts")
  .insert({
    title,
    slug,
    excerpt,
    content,
    cover_image: null,
    published: false,
  })
  .select()
  .single();

if (error) {
  console.error("Insert failed:", error);
  process.exit(1);
}

console.log("Inserted blog post:");
console.log(`  id: ${data.id}`);
console.log(`  slug: ${data.slug}`);
console.log(`  published: ${data.published}`);
console.log(`  public URL: /blog/${data.slug}`);
console.log(`  admin URL: /admin/blog/${data.id}`);
