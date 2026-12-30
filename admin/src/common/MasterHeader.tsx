import { Header, UserHeaderItem } from "@dextinity/cms-admin";

import { useAdminLanguage } from "./adminLanguage/AdminLanguageContext";
import { AdminLanguageSelect } from "./adminLanguage/AdminLanguageSelect";

export function MasterHeader() {
    const { language, languages, setLanguage } = useAdminLanguage();

    return (
        <Header>
            {languages.length > 1 && <AdminLanguageSelect languages={languages} value={language} onChange={setLanguage} />}
            <UserHeaderItem />
        </Header>
    );
}
