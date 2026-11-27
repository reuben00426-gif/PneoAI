import { AuthProvider } from "../lib/useAuth";
import SupportGuide from "../components/SupportGuide";
import "../styles/globals.css";

function MyApp({ Component, pageProps }) {
  return (
    <AuthProvider>
      <Component {...pageProps} />
      <SupportGuide />
    </AuthProvider>
  );
}

export default MyApp;
