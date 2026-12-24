import { useCallback, useEffect, useRef, useState } from "react";
import { SearchableSelect } from "@/cms/components/SearchInput/SearchSelectInput";
import { REQUIRED_ELEMENT as requireElements } from "@/cms/components/case/constants/caseConstants";
import { Area, mergeArea } from "@/cms/store/api/area";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { TriggerRect } from "@/core/utils/floatingPanel";
import { CaseFieldSectionProps } from "./types";
import StorePreviewHoverTooltip from "./StorePreviewHoverTooltip";

export const STORE_PREVIEW_HOVER_DELAY_MS = 150;

interface CaseAreaSelectProps extends CaseFieldSectionProps {
    areaList: Area[];
    disabled?: boolean;
    /**
     * The field is disabled because the incident location resolved to exactly
     * one Service Center polygon (create-time auto-lock), not because the case
     * already exists. Only changes the helper text shown to the dispatcher.
     */
    autoLocked?: boolean;
    /** Show the red required marker next to the label. */
    required?: boolean;
    /** Enable the hover preview of stores for each dropdown option. */
    enableStorePreview?: boolean;
    className?: string;
}

interface HoveredStorePreview {
    area: Area;
    anchor: TriggerRect;
}

/** "Service center" - the area that owns the case. */
export const CaseAreaSelect = ({
    caseState,
    onCaseChange,
    areaList,
    disabled = false,
    autoLocked = false,
    required = true,
    enableStorePreview = false,
    className = "2xsm:my-4 2xsm:mx-3",
}: CaseAreaSelectProps) => {
    const { t, language } = useTranslation();
    const [hoveredPreview, setHoveredPreview] = useState<HoveredStorePreview | null>(null);
    const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearHoverTimer = useCallback(() => {
        if (hoverTimerRef.current !== null) {
            clearTimeout(hoverTimerRef.current);
            hoverTimerRef.current = null;
        }
    }, []);

    const clearHoverPreview = useCallback(() => {
        clearHoverTimer();
        setHoveredPreview(previous => (previous === null ? previous : null));
    }, [clearHoverTimer]);

    useEffect(() => () => clearHoverTimer(), [clearHoverTimer]);

    const handleOptionHover = useCallback(
        (optionLabel: string, anchor: TriggerRect) => {
            if (!enableStorePreview) {
                return;
            }
            const nextArea = areaList.find(item => mergeArea(item, language) === optionLabel);
            if (!nextArea) {
                return;
            }
            clearHoverTimer();
            setHoveredPreview(previous => (previous === null ? previous : null));
            hoverTimerRef.current = setTimeout(() => {
                hoverTimerRef.current = null;
                setHoveredPreview({ area: nextArea, anchor });
            }, STORE_PREVIEW_HOVER_DELAY_MS);
        },
        [areaList, enableStorePreview, language, clearHoverTimer]
    );

    const handleOpenChange = useCallback(
        (isOpen: boolean) => {
            if (!isOpen) {
                clearHoverPreview();
            }
        },
        [clearHoverPreview]
    );

    const handleSetArea = (selectedName: string) => {
        clearHoverPreview();
        const selected = areaList.find(item => mergeArea(item, language) === selectedName);
        onCaseChange({ area: selected });
    };

    return (
        <div>
            <h3 className="w-auto text-gray-900 dark:text-gray-400 mx-3">
                {t("case.display.service_center")} : {required && requireElements}
            </h3>
            <SearchableSelect
                options={areaList.map(item => mergeArea(item, language))}
                value={caseState?.area ? mergeArea(caseState.area, language) : ""}
                disabled={disabled}
                onChange={handleSetArea}
                placeholder={t("case.display.select_service_center")}
                className={className}
                onOpenChange={enableStorePreview ? handleOpenChange : undefined}
                onOptionHover={enableStorePreview ? handleOptionHover : undefined}
                onOptionLeave={enableStorePreview ? clearHoverPreview : undefined}
            />
            {autoLocked && (
                <p className="mx-3 mt-1 text-xs text-gray-500 dark:text-gray-400">
                    {t("case.display.service_center_auto")}
                </p>
            )}
            {enableStorePreview && hoveredPreview && (
                <StorePreviewHoverTooltip
                    area={hoveredPreview.area}
                    anchor={hoveredPreview.anchor}
                />
            )}
        </div>
    );
};
