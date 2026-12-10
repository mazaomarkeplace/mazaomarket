type PayoutSnapshot = {
  payout_method_type?: "bank" | "mobile_money" | "lipa_number" | null;
  payout_provider?: string | null;
  payout_account_name?: string | null;
  payout_account_number?: string | null;
  payout_reference_number?: string | null;
  payout_method_snapshot_at?: string | null;
};

export default function PayoutMethodDetails({
  item,
  heading,
  missingMessage,
  className,
}: {
  item: PayoutSnapshot;
  heading: string;
  missingMessage: string;
  className: string;
}) {
  const methodType = item.payout_method_type;
  const methodLabel = methodType === "bank" ? "Bank Account"
    : methodType === "mobile_money" ? "Mobile Money"
      : methodType === "lipa_number" ? "Lipa Number" : null;
  const providerLabel = methodType === "bank" ? "Bank Name"
    : methodType === "mobile_money" ? "Mobile Network / Provider"
      : "Lipa Number Provider";
  const accountNameLabel = methodType === "bank" ? "Account Holder Name"
    : methodType === "mobile_money" ? "Registered Name"
      : "Business / Registered Name";
  const accountNumberLabel = methodType === "bank" ? "Account Number"
    : methodType === "mobile_money" ? "Mobile Money Phone Number"
      : "Lipa / Till / Paybill Number";
  return <div className={className}>
    <strong>{heading}</strong>
    {methodLabel && item.payout_provider && item.payout_account_name && item.payout_account_number ? <>
      <span>Method: <strong>{methodLabel}</strong></span>
      <span>{providerLabel}: <strong>{item.payout_provider}</strong></span>
      <span>{accountNameLabel}: <strong>{item.payout_account_name}</strong></span>
      <span>{accountNumberLabel}: <strong>{item.payout_account_number}</strong></span>
      {item.payout_reference_number && <span>Payment Reference Number: <strong>{item.payout_reference_number}</strong></span>}
      {item.payout_method_snapshot_at && <small>Details captured {new Date(item.payout_method_snapshot_at).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })} Tanzania time</small>}
    </> : <span className="commerce-warning">{missingMessage}</span>}
  </div>;
}
