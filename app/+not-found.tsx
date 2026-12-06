import {useRouter} from "expo-router";
import AppErrorView from "@/components/errors/AppErrorView";
import i18n from "@/i18n";

// Replaces expo-router's default "Unmatched Route" screen.
export default function NotFound() {
    const router = useRouter();
    return (
        <AppErrorView
            title={i18n.t('app.notFound.title')}
            message={i18n.t('app.notFound.message')}
            buttonText={i18n.t('app.notFound.goHome')}
            // replace keeps Back from returning to the invalid URL
            onButtonPress={() => router.replace('/')}
        />
    );
}
