extends CharacterBody3D

@export var walk_speed := 3.2
@export var sprint_speed := 5.1
@export var mouse_sensitivity := 0.0022
@export var gravity := 19.0

@onready var head: Node3D = $Head
@onready var camera: Camera3D = $Head/Camera3D
@onready var flashlight: SpotLight3D = $Head/Camera3D/Flashlight

var pitch := 0.0
var touch_look_id := -1
var touch_look_origin := Vector2.ZERO

func _ready() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if not _is_mobile() else Input.MOUSE_MODE_VISIBLE
	_build_mobile_controls()

func _is_mobile() -> bool:
	return OS.has_feature("mobile") or DisplayServer.is_touchscreen_available()

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		_rotate_view(event.relative)
	elif event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	elif event is InputEventScreenTouch:
		if event.pressed and event.position.x > get_viewport().size.x * 0.38:
			touch_look_id = event.index
			touch_look_origin = event.position
		elif not event.pressed and event.index == touch_look_id:
			touch_look_id = -1
	elif event is InputEventScreenDrag and event.index == touch_look_id:
		_rotate_view(event.relative * 1.15)

func _rotate_view(delta: Vector2) -> void:
	rotate_y(-delta.x * mouse_sensitivity)
	pitch = clampf(pitch - delta.y * mouse_sensitivity, deg_to_rad(-78), deg_to_rad(78))
	head.rotation.x = pitch

func _physics_process(delta: float) -> void:
	if not is_on_floor():
		velocity.y -= gravity * delta
	var input_dir := Vector2(
		float(Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT)) - float(Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT)),
		float(Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN)) - float(Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP))
	)
	var forward := -global_transform.basis.z
	var right := global_transform.basis.x
	var direction := (right * input_dir.x + forward * -input_dir.y).normalized()
	var speed := sprint_speed if Input.is_key_pressed(KEY_SHIFT) else walk_speed
	velocity.x = direction.x * speed
	velocity.z = direction.z * speed
	move_and_slide()
	if Input.is_key_just_pressed(KEY_F):
		flashlight.visible = not flashlight.visible
	if Input.is_key_just_pressed(KEY_ESCAPE):
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE

func _build_mobile_controls() -> void:
	if not _is_mobile():
		return
	var layer := CanvasLayer.new()
	add_child(layer)
	var hint := Label.new()
	hint.text = "ЛЕВАЯ СТОРОНА — движение: WASD / сенсорный стик   •   СПРАВА — обзор   •   F — фонарь"
	hint.position = Vector2(18, 18)
	hint.add_theme_font_size_override("font_size", 15)
	layer.add_child(hint)
