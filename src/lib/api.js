const BASE = `${process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api"}/patient`;

async function post(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON response */
  }

  if (!res.ok || !data || data.status !== true) {
    throw new Error(data?.message || "Something went wrong. Please try again.");
  }
  return data;
}

// API expects 91 + 10 digit number, e.g. 918667642578
export const toApiPhone = (phone10) => `91${phone10}`;

export const sendOtp = (phone10) => post("/send-otp", { phone: toApiPhone(phone10) });

export const verifyOtp = (phone10, otp) =>
  post("/verify-otp", { phone: toApiPhone(phone10), otp });