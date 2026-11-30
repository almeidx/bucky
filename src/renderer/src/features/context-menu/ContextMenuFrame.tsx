import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "../../components/ui/context-menu.js";

interface MenuPosition {
	x: number;
	y: number;
}

export function ContextMenuFrame({
	ariaLabel,
	children,
	onClose,
	position,
}: {
	ariaLabel: string;
	children: ReactNode;
	onClose: () => void;
	position: MenuPosition;
}): ReactElement {
	const triggerRef = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);

	useEffect(() => {
		triggerRef.current?.dispatchEvent(
			new MouseEvent("contextmenu", {
				bubbles: true,
				cancelable: true,
				clientX: position.x,
				clientY: position.y,
			}),
		);
	}, [position.x, position.y]);

	return (
		<ContextMenu
			open={open}
			onOpenChange={(open) => {
				setOpen(open);
				if (!open) {
					onClose();
				}
			}}
		>
			<ContextMenuTrigger ref={triggerRef} hidden />
			<ContextMenuContent
				aria-label={ariaLabel}
				onContextMenu={(event) => event.preventDefault()}
				onMouseDown={(event) => event.stopPropagation()}
			>
				{children}
			</ContextMenuContent>
		</ContextMenu>
	);
}
