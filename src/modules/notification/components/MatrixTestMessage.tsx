/** The result of a Matrix test notice under the bot it was sent from: green when it went out, red with the reason otherwise. */
export default function MatrixTestMessage({ message }: { message: { sent: boolean; text: string } | null }) {
  if (!message) return null;
  return (
    <p role="status" className={`text-exs mt-1 break-words ${message.sent ? "text-green-700 dark:text-green-400" : "text-danger"}`}>
      {message.text}
    </p>
  );
}
